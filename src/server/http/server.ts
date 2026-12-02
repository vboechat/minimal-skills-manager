import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import type { LoadSkills } from "../skills/load-skills.ts";
import { handleApiRequest, isApiPath } from "./api.ts";
import { sendText } from "./send-text.ts";
import { serveStaticFile } from "./static-files.ts";

export type AppServerOptions = {
  readonly webDirectory: string;
  readonly loadSkills: LoadSkills;
};

export function createAppServer(options: AppServerOptions): Server {
  const root = resolve(options.webDirectory);

  return createServer((request, response) => {
    handleRequest(root, options.loadSkills, request, response).catch((error: unknown) => {
      console.error(error);
      sendText(response, 500, "Internal Server Error");
    });
  });
}

async function handleRequest(
  root: string,
  loadSkills: LoadSkills,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    sendText(response, 405, "Method Not Allowed");
    return;
  }

  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

  if (isApiPath(pathname)) {
    await handleApiRequest(pathname, request, response, loadSkills);
    return;
  }

  await serveStaticFile(root, pathname, request, response);
}
