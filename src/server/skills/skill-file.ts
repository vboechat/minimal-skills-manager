import { readFile, realpath } from "node:fs/promises";
import { join, sep } from "node:path";

const SKILL_FILE = "SKILL.md";

// SKILL.md can be a symlink of its own, so it is read only when its real path is inside the skill's real folder.
export async function readSkillFile(folder: string): Promise<string> {
  const [folderPath, filePath] = await Promise.all([realpath(folder), realpath(join(folder, SKILL_FILE))]);

  if (!filePath.startsWith(folderPath + sep)) {
    throw new Error(`${SKILL_FILE} points outside the skill folder`);
  }

  return readFile(filePath, "utf8");
}
