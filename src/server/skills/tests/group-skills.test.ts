import assert from "node:assert/strict";
import { mkdir, realpath, symlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { groupSkills } from "../group-skills.ts";
import { scanSkillSources } from "../scan-skills.ts";
import type { SkillSource } from "../skill-sources.ts";
import { type TemporaryFolder, withTemporaryFolder } from "./temporary-folder.ts";

function agentSources(root: TemporaryFolder): readonly SkillSource[] {
  return [
    { name: "Shared", folders: [join(root.path, "agents", "skills")] },
    { name: "Claude Code", folders: [join(root.path, "claude", "skills")] },
    { name: "Cursor", folders: [join(root.path, "cursor", "skills")] },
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

async function scanAndGroup(sources: readonly SkillSource[]) {
  return groupSkills(await scanSkillSources(sources));
}

describe("groupSkills", () => {
  it("groups a skill symlinked into several agent folders into one skill", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("agents/skills/pdf/SKILL.md", "---\nname: pdf\ndescription: Work with PDFs\n---\n");
      await link(root, "agents/skills/pdf", "claude/skills/pdf");
      await link(root, "agents/skills/pdf", "cursor/skills/pdf");
      const realPath = await realpath(join(root.path, "agents", "skills", "pdf"));

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(skills, [
        {
          id: encodeId(realPath),
          name: "pdf",
          description: "Work with PDFs",
          path: realPath,
          agents: [
            { name: "Shared", isSymlink: false },
            { name: "Claude Code", isSymlink: true },
            { name: "Cursor", isSymlink: true },
          ],
        },
      ]);
    });
  });

  it("gives a skill the same ID whichever agent folder it was reached from", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("agents/skills/pdf/SKILL.md", "# PDF\n");
      await link(root, "agents/skills/pdf", "claude/skills/renamed-pdf");
      const [shared, claudeCode] = agentSources(root);
      assert.ok(shared && claudeCode);

      const [fromShared] = await scanAndGroup([shared]);
      const [fromClaudeCode] = await scanAndGroup([claudeCode]);

      assert.ok(fromShared && fromClaudeCode);
      assert.equal(fromClaudeCode.id, fromShared.id);
      assert.equal(Buffer.from(fromShared.id, "base64url").toString("utf8"), fromShared.path);
    });
  });

  it("keeps copies in different agent folders as separate skills", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("claude/skills/pdf/SKILL.md", "---\nname: pdf\n---\n");
      await root.write("cursor/skills/pdf/SKILL.md", "---\nname: pdf\n---\n");

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(
        skills.map((skill) => skill.agents),
        [[{ name: "Claude Code", isSymlink: false }], [{ name: "Cursor", isSymlink: false }]],
      );
      assert.notEqual(skills[0]?.id, skills[1]?.id);
    });
  });

  it("accepts a symlink pointing outside the agent folders", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("projects/app/skills/deploy/SKILL.md", "---\nname: deploy\n---\n");
      await link(root, "projects/app/skills/deploy", "claude/skills/deploy");
      const realPath = await realpath(join(root.path, "projects", "app", "skills", "deploy"));

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(skills, [
        {
          id: encodeId(realPath),
          name: "deploy",
          description: "",
          path: realPath,
          agents: [{ name: "Claude Code", isSymlink: true }],
        },
      ]);
    });
  });

  it("skips a broken symlink and keeps the other skills", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("claude/skills/fine/SKILL.md", "# Fine\n");
      await link(root, "gone", "claude/skills/broken");

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(
        skills.map((skill) => skill.name),
        ["fine"],
      );
    });
  });

  it("skips a skill whose symlink broke after the scan", async () => {
    await withTemporaryFolder(async (root) => {
      await link(root, "gone", "claude/skills/broken");
      const brokenPath = join(root.path, "claude", "skills", "broken");

      const skills = await groupSkills([
        { source: "Claude Code", skills: [{ name: "broken", description: "", path: brokenPath }] },
      ]);

      assert.deepEqual(skills, []);
    });
  });

  it("returns a symlink loop as a skill with an error, keyed by its link path in the real folder", async () => {
    await withTemporaryFolder(async (root) => {
      await link(root, "claude/skills/second", "claude/skills/first");
      await link(root, "claude/skills/first", "claude/skills/second");
      await link(root, "claude/skills", "cursor/skills");
      const firstPath = join(await realpath(root.path), "claude", "skills", "first");

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(
        skills.map((skill) => [skill.name, skill.agents]),
        [
          [
            "first",
            [
              { name: "Claude Code", isSymlink: true },
              { name: "Cursor", isSymlink: true },
            ],
          ],
          [
            "second",
            [
              { name: "Claude Code", isSymlink: true },
              { name: "Cursor", isSymlink: true },
            ],
          ],
        ],
      );
      assert.equal(skills[0]?.id, encodeId(firstPath));
      assert.equal(skills[0]?.path, firstPath);
      assert.ok(skills.every((skill) => skill.error));
    });
  });

  it("keeps the SKILL.md error of a shared skill", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("agents/skills/broken/SKILL.md", "---\nname: [unclosed\n---\n");
      await link(root, "agents/skills/broken", "claude/skills/broken");

      const skills = await scanAndGroup(agentSources(root));

      assert.equal(skills.length, 1);
      assert.equal(skills[0]?.agents.length, 2);
      assert.ok(skills[0]?.error);
    });
  });

  it("lists an agent once as a regular folder when it reaches the same skill through a link too", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("claude/skills/pdf/SKILL.md", "# PDF\n");
      await link(root, "claude/skills/pdf", "claude/skills/a-pdf");

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(
        skills.map((skill) => [skill.name, skill.agents]),
        [["pdf", [{ name: "Claude Code", isSymlink: false }]]],
      );
    });
  });

  it("names a skill after the real folder when an earlier agent reaches it through a renamed link", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("cursor/skills/pdf/SKILL.md", "# PDF\n");
      await link(root, "cursor/skills/pdf", "claude/skills/renamed-pdf");

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(
        skills.map((skill) => [skill.name, skill.agents]),
        [
          [
            "pdf",
            [
              { name: "Claude Code", isSymlink: true },
              { name: "Cursor", isSymlink: false },
            ],
          ],
        ],
      );
    });
  });

  it("names a skill reached only through renamed links after the real folder", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("projects/pdf/SKILL.md", "# PDF\n");
      await link(root, "projects/pdf", "claude/skills/renamed-pdf");
      await link(root, "projects/pdf", "cursor/skills/alias-pdf");

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(
        skills.map((skill) => [skill.name, skill.agents]),
        [
          [
            "pdf",
            [
              { name: "Claude Code", isSymlink: true },
              { name: "Cursor", isSymlink: true },
            ],
          ],
        ],
      );
    });
  });

  it("keeps the frontmatter name of a skill reached only through a renamed link", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("projects/pdf/SKILL.md", "---\nname: docs\n---\n");
      await link(root, "projects/pdf", "claude/skills/renamed-pdf");
      await link(root, "projects/pdf", "cursor/skills/alias-pdf");

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(
        skills.map((skill) => skill.name),
        ["docs"],
      );
    });
  });

  it("records a skill under a symlinked agent folder as a regular folder", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("agents/skills/pdf/SKILL.md", "# PDF\n");
      await link(root, "agents/skills", "claude/skills");

      const skills = await scanAndGroup(agentSources(root));

      assert.deepEqual(
        skills.map((skill) => skill.agents),
        [
          [
            { name: "Shared", isSymlink: false },
            { name: "Claude Code", isSymlink: false },
          ],
        ],
      );
    });
  });
});
