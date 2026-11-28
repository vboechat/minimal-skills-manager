import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import { sendText } from "./send-text.ts";
import { serveStaticFile } from "./static-files.ts";

export function createAppServer(webDirectory: string): Server {
  const root = resolve(webDirectory);

  return createServer((request, response) => {
    handleRequest(root, request, response).catch((error: unknown) => {
      console.error(error);
      sendText(response, 500, "Internal Server Error");
    });
  });
}

async function handleRequest(root: string, request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    sendText(response, 405, "Method Not Allowed");
    return;
  }

  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
  await serveStaticFile(root, pathname, request, response);
}
