import { parse } from "yaml";
import { isRecord } from "./type-guards.ts";

export type SkillFileDetails = {
  readonly name: string;
  readonly description: string;
  readonly error?: string;
};

// Only the fields the skill list needs. Other frontmatter fields (license, allowed-tools, metadata...) are ignored.
type Frontmatter = {
  readonly name: string | undefined;
  readonly description: string | undefined;
};

const EMPTY_FRONTMATTER: Frontmatter = { name: undefined, description: undefined };
const OPENING_DELIMITER = /^---[ \t]*\r?\n/;
const FRONTMATTER = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;

export function parseSkillFile(content: string, folderName: string): SkillFileDetails {
  try {
    const frontmatter = readFrontmatter(content.replace(/^\uFEFF/, ""));
    const name = frontmatter.name?.trim();

    return {
      name: name === undefined || name === "" ? folderName : name,
      description: frontmatter.description ?? "",
    };
  } catch (error) {
    return {
      name: folderName,
      description: "",
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function readFrontmatter(content: string): Frontmatter {
  if (!OPENING_DELIMITER.test(content)) {
    return EMPTY_FRONTMATTER;
  }

  const match = FRONTMATTER.exec(content);

  if (match === null) {
    throw new Error("the frontmatter is never closed with ---");
  }

  // yaml returns any; unknown forces every field to be checked before use.
  const parsed: unknown = parse(match[1] ?? "");

  if (parsed === null) {
    return EMPTY_FRONTMATTER;
  }

  if (!isRecord(parsed)) {
    throw new Error("the frontmatter must be a YAML mapping");
  }

  return {
    name: readText(parsed, "name"),
    description: readText(parsed, "description"),
  };
}

function readText(mapping: Record<string, unknown>, key: keyof Frontmatter): string | undefined {
  const value = mapping[key];

  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new Error(`the frontmatter field "${key}" must be text`);
  }

  return value;
}
