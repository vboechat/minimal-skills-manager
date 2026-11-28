import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { browserCommand } from "../open-browser.ts";

const url = "http://127.0.0.1:4125";

describe("browserCommand", () => {
  it("uses open on macOS", () => {
    assert.deepEqual(browserCommand(url, "darwin"), { command: "open", args: [url] });
  });

  it("uses start on Windows", () => {
    assert.deepEqual(browserCommand(url, "win32"), { command: "cmd", args: ["/c", "start", '""', url] });
  });

  it("uses xdg-open elsewhere", () => {
    assert.deepEqual(browserCommand(url, "linux"), { command: "xdg-open", args: [url] });
  });
});
