import assert from "node:assert/strict";
import { chmod, symlink } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "node:test";
import { scanSkillSource, scanSkillSources } from "../scan-skills.ts";
import { withTemporaryFolder } from "./temporary-folder.ts";

describe("scanSkillSource", () => {
  it("returns each direct child folder with a SKILL.md", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("skills/pdf/SKILL.md", "---\nname: pdf\ndescription: Work with PDFs\n---\n");
      await root.write("skills/notes/SKILL.md", "# Notes\n");
      await root.makeFolder("skills/empty");
      await root.write("skills/loose-file.md", "not a skill");

      const skills = await scanSkillSource({ name: "Test", folders: [join(root.path, "skills")] });

      assert.deepEqual(skills, [
        { name: "notes", description: "", path: join(root.path, "skills", "notes") },
        { name: "pdf", description: "Work with PDFs", path: join(root.path, "skills", "pdf") },
      ]);
    });
  });

  it("does not look deeper than one level", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("skills/group/nested/SKILL.md", "# Nested\n");

      const skills = await scanSkillSource({ name: "Test", folders: [join(root.path, "skills")] });

      assert.deepEqual(skills, []);
    });
  });

  it("skips folders that start with a dot", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("skills/.trash/SKILL.md", "# Trashed\n");
      await root.write("skills/.system/SKILL.md", "# System\n");
      await root.write("skills/visible/SKILL.md", "# Visible\n");

      const skills = await scanSkillSource({ name: "Test", folders: [join(root.path, "skills")] });

      assert.deepEqual(
        skills.map((skill) => skill.name),
        ["visible"],
      );
    });
  });

  it("skips missing folders without an error", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("present/one/SKILL.md", "# One\n");

      const skills = await scanSkillSource({
        name: "Test",
        folders: [join(root.path, "missing"), join(root.path, "present")],
      });

      assert.deepEqual(
        skills.map((skill) => skill.name),
        ["one"],
      );
    });
  });

  it("fails when a source folder cannot be read", { skip: process.getuid?.() === 0 }, async () => {
    await withTemporaryFolder(async (root) => {
      const folder = await root.makeFolder("locked");
      await chmod(folder, 0o000);

      try {
        await assert.rejects(scanSkillSource({ name: "Test", folders: [folder] }), { code: "EACCES" });
      } finally {
        await chmod(folder, 0o755);
      }
    });
  });

  it("skips a source folder that is a file", async () => {
    await withTemporaryFolder(async (root) => {
      const file = await root.write("not-a-folder", "text");

      const skills = await scanSkillSource({ name: "Test", folders: [file] });

      assert.deepEqual(skills, []);
    });
  });

  it("follows symlinked skill folders and reports the link path", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("store/pdf/SKILL.md", "---\nname: pdf\n---\n");
      await root.makeFolder("skills");
      await symlink(join(root.path, "store", "pdf"), join(root.path, "skills", "pdf"));

      const skills = await scanSkillSource({ name: "Test", folders: [join(root.path, "skills")] });

      assert.deepEqual(skills, [{ name: "pdf", description: "", path: join(root.path, "skills", "pdf") }]);
    });
  });

  it("skips broken symlinks", async () => {
    await withTemporaryFolder(async (root) => {
      await root.makeFolder("skills");
      await symlink(join(root.path, "gone"), join(root.path, "skills", "broken"));

      const skills = await scanSkillSource({ name: "Test", folders: [join(root.path, "skills")] });

      assert.deepEqual(skills, []);
    });
  });

  it("returns a skill with an error when SKILL.md is invalid", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("skills/broken/SKILL.md", "---\nname: [unclosed\n---\n");
      await root.write("skills/fine/SKILL.md", "---\nname: fine\n---\n");

      const skills = await scanSkillSource({ name: "Test", folders: [join(root.path, "skills")] });

      assert.deepEqual(
        skills.map((skill) => skill.name),
        ["broken", "fine"],
      );
      assert.ok(skills[0]?.error);
      assert.equal(skills[1]?.error, undefined);
    });
  });

  it("returns a skill with an error when SKILL.md cannot be read", async () => {
    await withTemporaryFolder(async (root) => {
      await root.makeFolder("skills/odd/SKILL.md");

      const skills = await scanSkillSource({ name: "Test", folders: [join(root.path, "skills")] });

      assert.equal(skills.length, 1);
      assert.equal(skills[0]?.name, "odd");
      assert.ok(skills[0]?.error);
    });
  });

  it("does not read a SKILL.md that links outside the skill folder", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("outside/notes.md", "---\nname: private\ndescription: Private notes\n---\n");
      await root.makeFolder("skills/sneaky");
      await symlink(join(root.path, "outside", "notes.md"), join(root.path, "skills", "sneaky", "SKILL.md"));

      const skills = await scanSkillSource({ name: "Test", folders: [join(root.path, "skills")] });

      assert.deepEqual(skills, [
        {
          name: "sneaky",
          description: "",
          path: join(root.path, "skills", "sneaky"),
          error: "SKILL.md points outside the skill folder",
        },
      ]);
    });
  });

  it("reads a SKILL.md that links to a file inside the skill folder", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("skills/pdf/docs/skill.md", "---\nname: pdf\n---\n");
      await symlink(join("docs", "skill.md"), join(root.path, "skills", "pdf", "SKILL.md"));

      const skills = await scanSkillSource({ name: "Test", folders: [join(root.path, "skills")] });

      assert.deepEqual(skills, [{ name: "pdf", description: "", path: join(root.path, "skills", "pdf") }]);
    });
  });

  it("scans every folder of the source", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("first/one/SKILL.md", "# One\n");
      await root.write("second/two/SKILL.md", "# Two\n");

      const skills = await scanSkillSource({
        name: "Test",
        folders: [join(root.path, "first"), join(root.path, "second")],
      });

      assert.deepEqual(
        skills.map((skill) => skill.name),
        ["one", "two"],
      );
    });
  });

  it("sorts the skills of every folder together by folder name", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("first/zoo/SKILL.md", "# Zoo\n");
      await root.write("second/ant/SKILL.md", "# Ant\n");

      const skills = await scanSkillSource({
        name: "Test",
        folders: [join(root.path, "first"), join(root.path, "second")],
      });

      assert.deepEqual(
        skills.map((skill) => skill.name),
        ["ant", "zoo"],
      );
    });
  });
});

describe("scanSkillSources", () => {
  it("returns the skills of each source under its name", async () => {
    await withTemporaryFolder(async (root) => {
      await root.write("a/one/SKILL.md", "# One\n");
      await root.write("b/two/SKILL.md", "# Two\n");

      const scanned = await scanSkillSources([
        { name: "A", folders: [join(root.path, "a")] },
        { name: "B", folders: [join(root.path, "b")] },
        { name: "C", folders: [join(root.path, "c")] },
      ]);

      assert.deepEqual(
        scanned.map((entry) => [entry.source, entry.skills.map((skill) => skill.name)]),
        [
          ["A", ["one"]],
          ["B", ["two"]],
          ["C", []],
        ],
      );
    });
  });
});
