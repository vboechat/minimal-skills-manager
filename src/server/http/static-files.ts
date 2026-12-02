import { readFile, realpath } from "node:fs/promises";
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

  const content = await readStaticFile(root, filePath);

  if (content === undefined) {
    sendText(response, 404, "Not Found");
    return;
  }

  response.writeHead(200, { "Content-Type": contentType, "Content-Length": content.length });
  response.end(request.method === "HEAD" ? undefined : content);
}

// resolveStaticFile only checks the path as text, so a symlink inside the web folder is followed here and refused
// when its real path leaves the web folder.
async function readStaticFile(root: string, filePath: string): Promise<Buffer | undefined> {
  try {
    const [realRoot, realFilePath] = await Promise.all([realpath(root), realpath(filePath)]);

    if (!realFilePath.startsWith(realRoot + sep)) {
      return undefined;
    }

    return await readFile(realFilePath);
  } catch (error) {
    if (isMissingFile(error)) {
      return undefined;
    }

    throw error;
  }
}

function isMissingFile(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR" || error.code === "EISDIR")
  );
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
