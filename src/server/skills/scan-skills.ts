import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parseSkillFile } from "./parse-skill-file.ts";
import type { SkillSource } from "./skill-sources.ts";

export type Skill = {
  readonly name: string;
  readonly description: string;
  readonly path: string;
  readonly error?: string;
};

export type ScannedSource = {
  readonly source: string;
  readonly skills: readonly Skill[];
};

const SKILL_FILE = "SKILL.md";

export async function scanSkillSources(sources: readonly SkillSource[]): Promise<readonly ScannedSource[]> {
  return Promise.all(
    sources.map(async (source) => ({ source: source.name, skills: await scanSkillSource(source) })),
  );
}

export async function scanSkillSource(source: SkillSource): Promise<readonly Skill[]> {
  const skillsPerFolder = await Promise.all(source.folders.map(scanFolder));

  return skillsPerFolder.flat().toSorted((left, right) => compareText(basename(left.path), basename(right.path)));
}

async function scanFolder(folder: string): Promise<readonly Skill[]> {
  const folderNames = await readFolderNames(folder);
  const skills = await Promise.all(
    folderNames
      .filter((folderName) => !folderName.startsWith("."))
      .map((folderName) => readSkill(join(folder, folderName), folderName)),
  );

  return skills.filter((skill) => skill !== undefined);
}

function compareText(left: string, right: string): number {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
}

async function readFolderNames(folder: string): Promise<readonly string[]> {
  try {
    return await readdir(folder);
  } catch (error) {
    if (isMissingPath(error)) {
      return [];
    }

    throw error;
  }
}

async function readSkill(path: string, folderName: string): Promise<Skill | undefined> {
  try {
    const content = await readFile(join(path, SKILL_FILE), "utf8");

    return { ...parseSkillFile(content, folderName), path };
  } catch (error) {
    if (isMissingPath(error)) {
      return undefined;
    }

    return {
      name: folderName,
      description: "",
      path,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function isMissingPath(error: unknown): boolean {
  return error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "ENOTDIR");
}
