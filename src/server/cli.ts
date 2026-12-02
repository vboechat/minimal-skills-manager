#!/usr/bin/env node
import { homedir } from "node:os";
import { join } from "node:path";
import { parseCliArguments } from "./cli/arguments.ts";
import { HOST, listenOnFreePort } from "./http/listen.ts";
import { openBrowser } from "./cli/open-browser.ts";
import { createAppServer } from "./http/server.ts";
import { loadSkills } from "./skills/load-skills.ts";
import { listSkillSources } from "./skills/skill-sources.ts";

const WEB_DIRECTORY = join(import.meta.dirname, "..", "web");

async function main(): Promise<void> {
  const options = parseCliArguments(process.argv.slice(2));
  const home = homedir();
  // The sources are listed on every request too, so a plugin installed while the server runs is picked up.
  const server = createAppServer({
    webDirectory: WEB_DIRECTORY,
    loadSkills: async () => loadSkills(await listSkillSources(home)),
  });
  const port = await listenOnFreePort(server, options.port);
  const url = `http://${HOST}:${port}`;

  console.log(startupMessage(url, options.open));

  if (options.open) {
    openBrowser(url);
  }

  process.once("SIGINT", () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
}

function startupMessage(url: string, isOpeningBrowser: boolean): string {
  const browserHint = isOpeningBrowser
    ? "Opening it in your browser. If it does not open, visit the URL above to see your skills."
    : "Open the URL above in your browser to see your skills.";

  return [`Minimal Skills Manager is running at ${url}`, browserHint, "Press Ctrl+C to stop."].join("\n");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`minimal-skills-manager: ${message}`);
  process.exit(1);
});
