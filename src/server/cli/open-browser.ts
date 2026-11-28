import { spawn } from "node:child_process";

type BrowserCommand = {
  readonly command: string;
  readonly args: readonly string[];
};

export function browserCommand(url: string, platform: NodeJS.Platform): BrowserCommand {
  if (platform === "darwin") {
    return { command: "open", args: [url] };
  }

  if (platform === "win32") {
    return { command: "cmd", args: ["/c", "start", '""', url] };
  }

  return { command: "xdg-open", args: [url] };
}

export function openBrowser(url: string): void {
  const { command, args } = browserCommand(url, process.platform);
  const child = spawn(command, args, { detached: true, stdio: "ignore" });

  child.on("error", (error) => {
    console.error(`could not open the browser (${error.message}); open ${url} manually`);
  });
  child.unref();
}
