import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GroupedSkill } from "../group-skills.ts";
import { findSkill } from "../skill-details.ts";

const skillPath = "/home/user/.claude/skills/pdf";
const skill: GroupedSkill = {
  id: Buffer.from(skillPath, "utf8").toString("base64url"),
  name: "pdf",
  description: "",
  path: skillPath,
  agents: [{ name: "Claude Code", isSymlink: false }],
};

describe("findSkill", () => {
  it("finds a skill by the ID the scan returned", () => {
    assert.equal(findSkill([skill], skill.id), skill);
  });

  // The server's URL parsing collapses ".." before the API sees it, so these reach findSkill only in this test.
  for (const id of ["..", "%2e%2e", "../pdf", skillPath, `${skill.id}=`, encodeURIComponent(skill.id) + "%00"]) {
    it(`refuses ${id}`, () => {
      assert.equal(findSkill([skill], id), undefined);
    });
  }
});
