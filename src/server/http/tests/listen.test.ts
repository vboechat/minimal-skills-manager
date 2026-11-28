import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, describe, it } from "node:test";
import { HOST, listenOnFreePort, MAX_PORT_ATTEMPTS } from "../listen.ts";

const servers: Server[] = [];

function trackedServer(): Server {
  const server = createServer();
  servers.push(server);
  return server;
}

async function occupiedPort(): Promise<number> {
  const server = trackedServer();
  await new Promise<void>((resolve) => server.listen(0, HOST, resolve));
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  return address.port;
}

async function occupy(port: number): Promise<void> {
  const server = trackedServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, resolve);
  });
}

after(() => {
  for (const server of servers) {
    server.close();
  }
});

describe("listenOnFreePort", () => {
  it("moves to the next port when the first one is in use", async () => {
    const busyPort = await occupiedPort();
    const server = trackedServer();

    const port = await listenOnFreePort(server, busyPort);

    assert.ok(port > busyPort && port < busyPort + MAX_PORT_ATTEMPTS);
    assert.equal(server.listening, true);
  });

  it("gives up after the fixed number of attempts", async () => {
    const firstPort = await occupiedPort();
    for (let offset = 1; offset < MAX_PORT_ATTEMPTS; offset += 1) {
      await occupy(firstPort + offset);
    }

    await assert.rejects(listenOnFreePort(trackedServer(), firstPort), /are all in use/);
  });

  it("reports errors other than EADDRINUSE", async () => {
    const server = trackedServer();
    server.listen = () => {
      server.emit("error", Object.assign(new Error("permission denied"), { code: "EACCES" }));
      return server;
    };

    await assert.rejects(listenOnFreePort(server, 80), /permission denied/);
  });
});
