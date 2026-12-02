import assert from "node:assert/strict";
import { mkdir, realpath, symlink } from "node:fs/promises";
import { get } from "node:http";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { loadSkills } from "../../skills/load-skills.ts";
import type { SkillSource } from "../../skills/skill-sources.ts";
import { type TemporaryFolder, withTemporaryFolder } from "../../skills/tests/temporary-folder.ts";
import { HOST } from "../listen.ts";
import { createAppServer } from "../server.ts";

function agentSources(root: TemporaryFolder): readonly SkillSource[] {
  return [
    { name: "Shared", folders: [join(root.path, "agents", "skills")] },
    { name: "Claude Code", folders: [join(root.path, "claude", "skills")] },
  ];
}

async function link(root: TemporaryFolder, target: string, linkPath: string): Promise<void> {
  const absoluteLinkPath = join(root.path, linkPath);
  await mkdir(dirname(absoluteLinkPath), { recursive: true });
  await symlink(join(root.path, target), absoluteLinkPath);
}

function encodeId(path: string): string {
  return Buffer.from(path, "utf8").toString("base64url");
}

async function withAppServer(root: TemporaryFolder, run: (baseUrl: string) => Promise<void>): Promise<void> {
  const server = createAppServer({
    webDirectory: join(root.path, "web"),
    loadSkills: () => loadSkills(agentSources(root)),
  });
  await new Promise<void>((resolve) => server.listen(0, HOST, resolve));
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");

  try {
    await run(`http://${HOST}:${address.port}`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

type RawResponse = {
  readonly status: number;
  readonly contentType: string;
  readonly body: string;
};

// fetch normalizes "..", "%2e%2e" and similar segments before sending; node:http sends the path exactly as given.
// The server's own URL parsing then collapses those segments, so a 404 for them comes from that step: findSkill and
// resolveStaticFile are tested with ".." directly in their own unit tests.
function rawGet(baseUrl: string, path: string): Promise<RawResponse> {
  const { hostname, port } = new URL(baseUrl);

  return new Promise((resolve, reject) => {
    get({ hostname, port, path }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () =>
        resolve({
          status: response.statusCode ?? 0,
          contentType: response.headers["content-type"] ?? "",
          body: Buffer.concat(chunks).toString("utf8"),
        }),
      );
    }).on("error", reject);
  });
}

async function getJson(baseUrl: string, path: string): Promise<{ readonly status: number; readonly body: unknown }> {
  const response = await rawGet(baseUrl, path);
  assert.match(response.contentType, /^application\/json/, path);

  return { status: response.status, body: JSON.parse(response.body) };
}

describe("GET /api/skills", () => {
  it("lists the grouped skills sorted by name", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("agents/skills/pdf/SKILL.md", "---\nname: pdf\ndescription: Work with PDFs\n---\n");
      await link(root, "agents/skills/pdf", "claude/skills/pdf");
      await root.write("claude/skills/broken/SKILL.md", "---\nname: [unclosed\n---\n");
      await root.write("claude/skills/Alpha/SKILL.md", "# Alpha\n");
      const realRoot = await realpath(root.path);

      await withAppServer(root, async (baseUrl) => {
        const { status, body } = await getJson(baseUrl, "/api/skills");

        assert.equal(status, 200);
        assert.ok(Array.isArray(body));
        assert.deepEqual(
          body.map((skill: { name: string }) => skill.name),
          ["Alpha", "broken", "pdf"],
        );
        assert.deepEqual(body[2], {
          id: encodeId(join(realRoot, "agents", "skills", "pdf")),
          name: "pdf",
          description: "Work with PDFs",
          path: join(realRoot, "agents", "skills", "pdf"),
          agents: [
            { name: "Shared", isSymlink: false },
            { name: "Claude Code", isSymlink: true },
          ],
        });
        assert.equal(typeof body[1].error, "string");
      });
    });
  });
});

describe("GET /api/skills/:id", () => {
  it("returns the skill with its SKILL.md content and its files", async () => {
    await withTemporaryFolder(async (root) => {
      const content = "---\nname: pdf\n---\n# PDF\n";
      await root.write("agents/skills/pdf/SKILL.md", content);
      await root.write("agents/skills/pdf/scripts/split.py", "print()\n");
      await root.write("agents/skills/pdf/.git/HEAD", "ref\n");
      await root.write("outside/secret.txt", "secret\n");
      await link(root, "outside", "agents/skills/pdf/linked-folder");
      const realPath = await realpath(join(root.path, "agents", "skills", "pdf"));

      await withAppServer(root, async (baseUrl) => {
        const { status, body } = await getJson(baseUrl, `/api/skills/${encodeId(realPath)}`);

        assert.equal(status, 200);
        assert.deepEqual(body, {
          id: encodeId(realPath),
          name: "pdf",
          description: "",
          path: realPath,
          agents: [{ name: "Shared", isSymlink: false }],
          content,
          files: ["SKILL.md", "linked-folder", "scripts/split.py"],
        });
      });
    });
  });

  it("returns a skill whose symlink points outside the agent folders", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("projects/app/skills/deploy/SKILL.md", "# Deploy\n");
      await link(root, "projects/app/skills/deploy", "claude/skills/deploy");
      const realPath = await realpath(join(root.path, "projects", "app", "skills", "deploy"));

      await withAppServer(root, async (baseUrl) => {
        const { status, body } = await getJson(baseUrl, `/api/skills/${encodeId(realPath)}`);

        assert.equal(status, 200);
        assert.deepEqual(body, {
          id: encodeId(realPath),
          name: "deploy",
          description: "",
          path: realPath,
          agents: [{ name: "Claude Code", isSymlink: true }],
          content: "# Deploy\n",
          files: ["SKILL.md"],
        });
      });
    });
  });

  it("reads nothing from a SKILL.md that links outside the skill folder", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("outside/notes.md", "---\nname: private\ndescription: Private notes\n---\n# Private notes\n");
      await root.makeFolder("claude/skills/sneaky");
      await link(root, "outside/notes.md", "claude/skills/sneaky/SKILL.md");
      const realPath = await realpath(join(root.path, "claude", "skills", "sneaky"));
      const expectedSkill = {
        id: encodeId(realPath),
        name: "sneaky",
        description: "",
        path: realPath,
        error: "SKILL.md points outside the skill folder",
        agents: [{ name: "Claude Code", isSymlink: false }],
      };

      await withAppServer(root, async (baseUrl) => {
        const list = await getJson(baseUrl, "/api/skills");
        const details = await getJson(baseUrl, `/api/skills/${encodeId(realPath)}`);

        assert.deepEqual(list.body, [expectedSkill]);
        assert.equal(details.status, 200);
        assert.deepEqual(details.body, { ...expectedSkill, content: "", files: ["SKILL.md"] });
      });
    });
  });
});

describe("skill ID guard", () => {
  async function refusedIds(root: TemporaryFolder): Promise<readonly [string, string][]> {
    const realRoot = await realpath(root.path);
    const skillPath = join(realRoot, "claude", "skills", "pdf");
    const validId = encodeId(skillPath);

    return [
      ["..", "/api/skills/.."],
      ["encoded ..", "/api/skills/%2e%2e"],
      ["encoded ../ prefix", "/api/skills/%2e%2e%2fpdf"],
      ["invalid base64url", "/api/skills/not*base64url!"],
      ["standard base64 alphabet", `/api/skills/${Buffer.from(skillPath).toString("base64")}`],
      ["padded base64url", `/api/skills/${validId}==`],
      ["a path outside the scan", `/api/skills/${encodeId("/etc")}`],
      ["the agent folder", `/api/skills/${encodeId(join(realRoot, "claude", "skills"))}`],
      ["a folder inside a skill", `/api/skills/${encodeId(join(skillPath, "scripts"))}`],
      ["a file inside a skill", `/api/skills/${encodeId(join(skillPath, "SKILL.md"))}`],
      ["a skill folder that no agent lists", `/api/skills/${encodeId(join(realRoot, "outside", "hidden"))}`],
      ["a path with ..", `/api/skills/${encodeId(`${skillPath}/../../../outside/hidden`)}`],
      ["a skill path with a trailing /.", `/api/skills/${encodeId(`${skillPath}/.`)}`],
      ["a skill path with a trailing /", `/api/skills/${encodeId(`${skillPath}/`)}`],
      ["an empty ID", "/api/skills/"],
      ["a path after the ID", `/api/skills/${validId}/SKILL.md`],
    ];
  }

  it("answers 404 with a JSON error for any ID the scan did not return", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("claude/skills/pdf/SKILL.md", "# PDF\n");
      await root.write("claude/skills/pdf/scripts/split.py", "print()\n");
      await root.write("outside/hidden/SKILL.md", "# Hidden\n");

      await withAppServer(root, async (baseUrl) => {
        for (const [label, path] of await refusedIds(root)) {
          const { status, body } = await getJson(baseUrl, path);

          assert.equal(status, 404, label);
          assert.ok(typeof body === "object" && body !== null && "error" in body, label);
        }
      });
    });
  });

  it("answers 404 for other API paths", async () => {
    await withTemporaryFolder(async (root) => {
      await withAppServer(root, async (baseUrl) => {
        for (const path of ["/api", "/api/", "/api/other", "/api/skills/x/y"]) {
          const { status } = await getJson(baseUrl, path);

          assert.equal(status, 404, path);
        }
      });
    });
  });
});

describe("static assets", () => {
  it("serves index.html and the built assets", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("web/index.html", "<!doctype html>");
      await root.write("web/main.js", "console.log(1);");

      await withAppServer(root, async (baseUrl) => {
        const index = await fetch(`${baseUrl}/`);
        const script = await fetch(`${baseUrl}/main.js`);

        assert.equal(index.status, 200);
        assert.equal(await index.text(), "<!doctype html>");
        assert.equal(script.status, 200);
        assert.match(script.headers.get("content-type") ?? "", /^text\/javascript/);
      });
    });
  });

  it("answers 404 for any other path and never leaves the web folder", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("web/index.html", "<!doctype html>");
      await root.write("secret.html", "secret");
      await link(root, "secret.html", "web/leak.html");

      await withAppServer(root, async (baseUrl) => {
        for (const path of [
          "/missing.js",
          "/skills/pdf",
          "/leak.html",
          "/../secret.html",
          "/%2e%2e/secret.html",
          "/..%2fsecret.html",
        ]) {
          const response = await rawGet(baseUrl, path);

          assert.equal(response.status, 404, path);
          assert.notEqual(response.body, "secret", path);
        }
      });
    });
  });
});
