import { lstat, realpath } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { isMissingPath } from "./file-errors.ts";
import { readSkill, type ScannedSource, type Skill } from "./scan-skills.ts";

export type SkillAgent = {
  readonly name: string;
  readonly isSymlink: boolean;
};

// `path` is the real path of the skill folder, and `id` is that path encoded as base64url.
export type GroupedSkill = Skill & {
  readonly id: string;
  readonly agents: readonly SkillAgent[];
};

type SkillEntry = {
  readonly agent: SkillAgent;
  readonly skill: Skill;
  readonly realPath: string;
};

// Groups the skills found under each source by real path, so a skill symlinked into several agent folders is one skill.
export async function groupSkills(scannedSources: readonly ScannedSource[]): Promise<readonly GroupedSkill[]> {
  const resolvedEntries = await Promise.all(
    scannedSources.flatMap((scanned) => scanned.skills.map((skill) => resolveEntry(scanned.source, skill))),
  );
  const entries = resolvedEntries.filter((entry) => entry !== undefined);
  const firstEntries = entries.filter(
    (entry, index) => entries.findIndex((other) => other.realPath === entry.realPath) === index,
  );

  return Promise.all(
    firstEntries.map((first) =>
      toGroupedSkill(
        first,
        entries.filter((entry) => entry.realPath === first.realPath),
      ),
    ),
  );
}

async function resolveEntry(agentName: string, skill: Skill): Promise<SkillEntry | undefined> {
  const isSymlink = await readIsSymlink(skill.path);

  if (isSymlink === undefined) {
    return undefined;
  }

  const agent = { name: agentName, isSymlink };

  try {
    return { agent, skill, realPath: await realpath(skill.path) };
  } catch (error) {
    // A broken symlink is skipped, as the scanner does.
    if (isMissingPath(error)) {
      return undefined;
    }

    // A link that cannot be resolved for another reason (a loop, for example) stays a skill of its own,
    // keyed by its resolved parent folder plus the link name.
    return {
      agent,
      skill: { ...skill, error: skill.error ?? (error instanceof Error ? error.message : String(error)) },
      realPath: await resolveParentFolder(skill.path),
    };
  }
}

// Resolves the folder holding the link, so the same link reached through two spellings of a folder gets one ID.
async function resolveParentFolder(path: string): Promise<string> {
  try {
    return join(await realpath(dirname(path)), basename(path));
  } catch {
    return path;
  }
}

async function readIsSymlink(path: string): Promise<boolean | undefined> {
  try {
    const stats = await lstat(path);

    return stats.isSymbolicLink();
  } catch (error) {
    if (isMissingPath(error)) {
      return undefined;
    }

    throw error;
  }
}

async function toGroupedSkill(first: SkillEntry, entries: readonly SkillEntry[]): Promise<GroupedSkill> {
  const agentNames = [...new Set(entries.map((entry) => entry.agent.name))];
  const agents = agentNames.map((name) => ({
    name,
    isSymlink: entries.filter((entry) => entry.agent.name === name).every((entry) => entry.agent.isSymlink),
  }));
  const skill = await readCanonicalSkill(first, entries);

  return {
    ...skill,
    id: Buffer.from(first.realPath, "utf8").toString("base64url"),
    path: first.realPath,
    agents,
  };
}

// The entries share one SKILL.md, but a name that falls back to the folder name depends on the folder it was read from.
// A regular folder already has the real folder name. When every entry is a link, SKILL.md is read again from the real folder.
async function readCanonicalSkill(first: SkillEntry, entries: readonly SkillEntry[]): Promise<Skill> {
  const regularEntry = entries.find((entry) => !entry.agent.isSymlink);

  if (regularEntry !== undefined) {
    return regularEntry.skill;
  }

  const skill = await readSkill(first.realPath, basename(first.realPath));

  return skill ?? first.skill;
}
