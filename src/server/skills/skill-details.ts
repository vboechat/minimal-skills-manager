import { type Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { GroupedSkill } from "./group-skills.ts";
import { readSkillFile } from "./skill-file.ts";

export type SkillDetails = GroupedSkill & {
  readonly content: string;
  // Paths relative to the skill folder, with "/" as the separator.
  readonly files: readonly string[];
};

type SkillFileContent = {
  readonly content: string;
  readonly error?: string;
};

// The ID must be one the scan returned. Nothing is decoded, so a path that is not a scanned skill can never be reached,
// even when it sits inside an agent folder, and a skill whose symlink points outside the agent folders still is.
export function findSkill(skills: readonly GroupedSkill[], id: string): GroupedSkill | undefined {
  return skills.find((skill) => skill.id === id);
}

export async function readSkillDetails(skill: GroupedSkill): Promise<SkillDetails> {
  const [skillFile, files] = await Promise.all([readSkillFileContent(skill.path), listSkillFiles(skill.path, "")]);
  const error = skill.error ?? skillFile.error;

  return {
    ...skill,
    ...(error === undefined ? {} : { error }),
    content: skillFile.content,
    files,
  };
}

async function readSkillFileContent(folder: string): Promise<SkillFileContent> {
  try {
    return { content: await readSkillFile(folder) };
  } catch (error) {
    return { content: "", error: error instanceof Error ? error.message : String(error) };
  }
}

// Symlinks are listed but never followed, and hidden entries (such as .git) are skipped, as the scanner skips hidden folders.
async function listSkillFiles(folder: string, relativeFolder: string): Promise<readonly string[]> {
  const entries = await readEntries(join(folder, relativeFolder));
  const filesPerEntry = await Promise.all(
    entries
      .filter((entry) => !entry.name.startsWith("."))
      .map((entry) => {
        const relativePath = relativeFolder === "" ? entry.name : `${relativeFolder}/${entry.name}`;

        return entry.isDirectory() ? listSkillFiles(folder, relativePath) : [relativePath];
      }),
  );

  return filesPerEntry.flat().toSorted();
}

// A folder that cannot be read (removed after the scan, no permission, a symlink loop) lists no files.
async function readEntries(folder: string): Promise<readonly Dirent[]> {
  try {
    return await readdir(folder, { withFileTypes: true });
  } catch {
    return [];
  }
}
