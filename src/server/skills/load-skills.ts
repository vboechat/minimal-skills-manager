import { type GroupedSkill, groupSkills } from "./group-skills.ts";
import { scanSkillSources } from "./scan-skills.ts";
import type { SkillSource } from "./skill-sources.ts";

export type LoadSkills = () => Promise<readonly GroupedSkill[]>;

// Scans and groups on every call, so a skill installed or removed while the server runs shows up on the next request.
export async function loadSkills(sources: readonly SkillSource[]): Promise<readonly GroupedSkill[]> {
  const skills = await groupSkills(await scanSkillSources(sources));

  return skills.toSorted(compareSkills);
}

function compareSkills(left: GroupedSkill, right: GroupedSkill): number {
  const byName = left.name.localeCompare(right.name, "en", { sensitivity: "base" });

  if (byName !== 0) {
    return byName;
  }

  return left.path.localeCompare(right.path, "en");
}
