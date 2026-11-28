import type { ServerResponse } from "node:http";

export function sendText(response: ServerResponse, status: number, body: string): void {
  if (response.headersSent) {
    response.end();
    return;
  }

  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(body);
}
