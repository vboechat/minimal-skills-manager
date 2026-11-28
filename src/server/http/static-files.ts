import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { sendText } from "./send-text.ts";

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

export async function serveStaticFile(
  root: string,
  pathname: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const filePath = resolveStaticFile(root, pathname);
  const contentType = filePath === undefined ? undefined : CONTENT_TYPES[extname(filePath)];

  if (filePath === undefined || contentType === undefined) {
    sendText(response, 404, "Not Found");
    return;
  }

  const content = await readFile(filePath).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT" || error.code === "EISDIR") {
      return undefined;
    }

    throw error;
  });

  if (content === undefined) {
    sendText(response, 404, "Not Found");
    return;
  }

  response.writeHead(200, { "Content-Type": contentType, "Content-Length": content.length });
  response.end(request.method === "HEAD" ? undefined : content);
}

export function resolveStaticFile(root: string, pathname: string): string | undefined {
  const relativePath = pathname === "/" ? "index.html" : safeDecode(pathname);

  if (relativePath === undefined || relativePath.includes("\0")) {
    return undefined;
  }

  const filePath = resolve(join(root, relativePath));

  if (!filePath.startsWith(root + sep)) {
    return undefined;
  }

  return filePath;
}

function safeDecode(pathname: string): string | undefined {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
}
