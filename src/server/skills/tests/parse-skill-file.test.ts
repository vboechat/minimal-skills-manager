import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSkillFile } from "../parse-skill-file.ts";

describe("parseSkillFile", () => {
  it("reads name and description from the frontmatter", () => {
    const content = "---\nname: pdf\ndescription: Work with PDF files\n---\n\n# PDF\n";

    assert.deepEqual(parseSkillFile(content, "folder-name"), {
      name: "pdf",
      description: "Work with PDF files",
    });
  });

  it("reads multi-line descriptions", () => {
    const content = "---\nname: pdf\ndescription: >\n  First line\n  second line\n---\n";

    assert.deepEqual(parseSkillFile(content, "pdf"), {
      name: "pdf",
      description: "First line second line\n",
    });
  });

  for (const [description, fence] of [
    ["trailing spaces", "---  "],
    ["a trailing tab", "---\t"],
  ] as const) {
    it(`accepts an opening fence with ${description}`, () => {
      assert.deepEqual(parseSkillFile(`${fence}\nname: pdf\ndescription: Work with PDFs\n---\n`, "folder-name"), {
        name: "pdf",
        description: "Work with PDFs",
      });
    });
  }

  it("accepts Windows line endings", () => {
    const content = "---\r\nname: pdf\r\ndescription: Work with PDF files\r\n---\r\n# PDF\r\n";

    assert.deepEqual(parseSkillFile(content, "folder-name"), {
      name: "pdf",
      description: "Work with PDF files",
    });
  });

  it("uses the folder name and an empty description without frontmatter", () => {
    assert.deepEqual(parseSkillFile("# Just markdown\n", "my-skill"), {
      name: "my-skill",
      description: "",
    });
  });

  it("uses the folder name when the frontmatter has no name", () => {
    assert.deepEqual(parseSkillFile("---\ndescription: Only a description\n---\n", "my-skill"), {
      name: "my-skill",
      description: "Only a description",
    });
  });

  it("uses the folder name and an empty description for an empty frontmatter", () => {
    assert.deepEqual(parseSkillFile("---\n---\n# Title\n", "my-skill"), {
      name: "my-skill",
      description: "",
    });
  });

  it("returns an error for invalid YAML", () => {
    const result = parseSkillFile("---\nname: [unclosed\n---\n", "my-skill");

    assert.equal(result.name, "my-skill");
    assert.equal(result.description, "");
    assert.ok(result.error);
  });

  it("returns an error when the frontmatter is never closed", () => {
    const result = parseSkillFile("---\nname: pdf\n", "my-skill");

    assert.equal(result.name, "my-skill");
    assert.ok(result.error);
  });

  it("returns an error when the frontmatter is not a mapping", () => {
    const result = parseSkillFile("---\n- one\n- two\n---\n", "my-skill");

    assert.equal(result.name, "my-skill");
    assert.ok(result.error);
  });

  it("returns an error when the name is not text", () => {
    assert.ok(parseSkillFile("---\nname: 42\n---\n", "my-skill").error);
  });

  it("returns an error when the description is not text", () => {
    assert.ok(parseSkillFile("---\ndescription: [a, b]\n---\n", "my-skill").error);
  });

  for (const emptyName of ['""', '"   "']) {
    it(`uses the folder name when the name is ${emptyName}`, () => {
      assert.deepEqual(parseSkillFile(`---\nname: ${emptyName}\n---\n`, "my-skill"), {
        name: "my-skill",
        description: "",
      });
    });
  }

  it("ignores a byte order mark before the frontmatter", () => {
    assert.deepEqual(parseSkillFile("\uFEFF---\nname: pdf\n---\n", "my-skill"), {
      name: "pdf",
      description: "",
    });
  });
});
