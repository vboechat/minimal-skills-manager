import type { Server } from "node:http";

export const HOST = "127.0.0.1";
export const MAX_PORT_ATTEMPTS = 10;
const HIGHEST_PORT = 65535;

export async function listenOnFreePort(server: Server, startPort: number): Promise<number> {
  const lastPort = Math.min(startPort + MAX_PORT_ATTEMPTS - 1, HIGHEST_PORT);

  for (let port = startPort; port <= lastPort; port += 1) {
    const isListening = await tryListen(server, port);

    if (isListening) {
      return port;
    }
  }

  throw new Error(`ports ${startPort} to ${lastPort} are all in use; pick another with --port <number>`);
}

function tryListen(server: Server, port: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const onError = (error: NodeJS.ErrnoException) => {
      server.off("listening", onListening);

      if (error.code === "EADDRINUSE") {
        resolve(false);
        return;
      }

      reject(error);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve(true);
    };

    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, HOST);
  });
}
