import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { listSkillSources } from "../skill-sources.ts";
import { withTemporaryFolder } from "./temporary-folder.ts";

describe("listSkillSources", () => {
  it("lists the agents from the spec with their folders", async () => {
    await withTemporaryFolder(async (home) => {
      const sources = await listSkillSources(home.path);

      assert.deepEqual(sources, [
        { name: "Shared", folders: [join(home.path, ".agents", "skills")] },
        { name: "Claude Code", folders: [join(home.path, ".claude", "skills")] },
        { name: "Claude Code plugins", folders: [] },
        { name: "Cursor", folders: [join(home.path, ".cursor", "skills")] },
        { name: "Codex", folders: [join(home.path, ".codex", "skills")] },
      ]);
    });
  });

  it("reads the skills folder of each installed plugin", async () => {
    await withTemporaryFolder(async (home) => {
      const installPath = join(home.path, "elsewhere", "superpowers");
      await home.write(
        ".claude/plugins/installed_plugins.json",
        JSON.stringify({
          version: 2,
          plugins: {
            "superpowers@official": [{ scope: "user", installPath, version: "1.0.0" }],
          },
        }),
      );

      const sources = await listSkillSources(home.path);

      assert.deepEqual(pluginFolders(sources), [join(installPath, "skills")]);
    });
  });

  it("lists a plugin installed in several scopes once", async () => {
    await withTemporaryFolder(async (home) => {
      const installPath = join(home.path, "plugin");
      await home.write(
        ".claude/plugins/installed_plugins.json",
        JSON.stringify({
          version: 2,
          plugins: {
            "one@market": [
              { scope: "user", installPath },
              { scope: "project", installPath },
            ],
          },
        }),
      );

      const sources = await listSkillSources(home.path);

      assert.deepEqual(pluginFolders(sources), [join(installPath, "skills")]);
    });
  });

  it("reads the version 1 format, with one install per plugin", async () => {
    await withTemporaryFolder(async (home) => {
      const installPath = join(home.path, "plugin");
      await home.write(
        ".claude/plugins/installed_plugins.json",
        JSON.stringify({
          version: 1,
          plugins: {
            "one@market": { installPath, version: "1.0.0" },
          },
        }),
      );

      const sources = await listSkillSources(home.path);

      assert.deepEqual(pluginFolders(sources), [join(installPath, "skills")]);
    });
  });

  it("ignores plugin entries without an absolute installPath", async () => {
    await withTemporaryFolder(async (home) => {
      const installPath = join(home.path, "valid");
      await home.write(
        ".claude/plugins/installed_plugins.json",
        JSON.stringify({
          version: 2,
          plugins: {
            "valid@market": [{ installPath }],
            "relative@market": [{ installPath: "relative/path" }],
            "missing@market": [{}],
            "wrong-type@market": [{ installPath: 42 }],
            "not-a-list@market": "nope",
          },
        }),
      );

      const sources = await listSkillSources(home.path);

      assert.deepEqual(pluginFolders(sources), [join(installPath, "skills")]);
    });
  });

  it("skips plugins when installed_plugins.json is missing", async () => {
    await withTemporaryFolder(async (home) => {
      const sources = await listSkillSources(home.path);

      assert.deepEqual(pluginFolders(sources), []);
    });
  });

  for (const [description, content] of [
    ["is not JSON", "not json {"],
    ["is not an object", "[]"],
    ["has no plugins field", JSON.stringify({ version: 2 })],
    ["has a plugins field that is not an object", JSON.stringify({ plugins: [] })],
  ] as const) {
    it(`skips plugins when installed_plugins.json ${description}`, async () => {
      await withTemporaryFolder(async (home) => {
        await home.write(".claude/plugins/installed_plugins.json", content);

        const sources = await listSkillSources(home.path);

        assert.deepEqual(pluginFolders(sources), []);
      });
    });
  }
});

function pluginFolders(sources: Awaited<ReturnType<typeof listSkillSources>>): readonly string[] {
  return sources.find((source) => source.name === "Claude Code plugins")?.folders ?? [];
}
