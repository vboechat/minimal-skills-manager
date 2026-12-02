import type { IncomingMessage, ServerResponse } from "node:http";
import type { LoadSkills } from "../skills/load-skills.ts";
import { findSkill, readSkillDetails } from "../skills/skill-details.ts";
import { sendJson } from "./send-json.ts";

const API_PATH = "/api";
const SKILLS_PATH = `${API_PATH}/skills`;

export function isApiPath(pathname: string): boolean {
  return pathname === API_PATH || pathname.startsWith(`${API_PATH}/`);
}

export async function handleApiRequest(
  pathname: string,
  request: IncomingMessage,
  response: ServerResponse,
  loadSkills: LoadSkills,
): Promise<void> {
  if (pathname === SKILLS_PATH) {
    sendJson(request, response, 200, await loadSkills());
    return;
  }

  const id = readSkillId(pathname);

  if (id === undefined) {
    sendJson(request, response, 404, { error: "Not found" });
    return;
  }

  const skill = findSkill(await loadSkills(), id);

  if (skill === undefined) {
    sendJson(request, response, 404, { error: "Skill not found" });
    return;
  }

  sendJson(request, response, 200, await readSkillDetails(skill));
}

// The ID is taken as sent, without percent-decoding: a base64url ID never needs it.
function readSkillId(pathname: string): string | undefined {
  if (!pathname.startsWith(`${SKILLS_PATH}/`)) {
    return undefined;
  }

  const id = pathname.slice(SKILLS_PATH.length + 1);

  if (id === "" || id.includes("/")) {
    return undefined;
  }

  return id;
}
