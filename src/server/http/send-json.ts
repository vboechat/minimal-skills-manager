import type { IncomingMessage, ServerResponse } from "node:http";

export function sendJson(request: IncomingMessage, response: ServerResponse, status: number, body: unknown): void {
  const content = Buffer.from(JSON.stringify(body), "utf8");

  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": content.length,
    "Cache-Control": "no-store",
  });
  response.end(request.method === "HEAD" ? undefined : content);
}
