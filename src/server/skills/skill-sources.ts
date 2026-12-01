import { readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { isRecord, isUnknownArray } from "./type-guards.ts";

export type SkillSource = {
  readonly name: string;
  readonly folders: readonly string[];
};

export async function listSkillSources(home: string): Promise<readonly SkillSource[]> {
  return [
    { name: "Shared", folders: [join(home, ".agents", "skills")] },
    { name: "Claude Code", folders: [join(home, ".claude", "skills")] },
    { name: "Claude Code plugins", folders: await listPluginSkillFolders(home) },
    { name: "Cursor", folders: [join(home, ".cursor", "skills")] },
    { name: "Codex", folders: [join(home, ".codex", "skills")] },
  ];
}

type PluginInstall = {
  readonly installPath: string;
};

// installed_plugins.json is internal to Claude Code: any unexpected shape means no plugins.
async function listPluginSkillFolders(home: string): Promise<readonly string[]> {
  const installedPluginsFile = join(home, ".claude", "plugins", "installed_plugins.json");

  try {
    const installedPlugins: unknown = JSON.parse(await readFile(installedPluginsFile, "utf8"));
    const installPaths = readPluginInstalls(installedPlugins)
      .map((install) => install.installPath)
      .filter((installPath) => isAbsolute(installPath));

    return [...new Set(installPaths)].map((installPath) => join(installPath, "skills"));
  } catch {
    return [];
  }
}

function readPluginInstalls(installedPlugins: unknown): readonly PluginInstall[] {
  if (!isRecord(installedPlugins) || !isRecord(installedPlugins.plugins)) {
    return [];
  }

  // Version 1 maps each plugin to one install; version 2 maps it to a list of installs.
  return Object.values(installedPlugins.plugins)
    .flatMap((installs) => (isUnknownArray(installs) ? installs : [installs]))
    .filter(isPluginInstall);
}

function isPluginInstall(value: unknown): value is PluginInstall {
  return isRecord(value) && typeof value.installPath === "string";
}
