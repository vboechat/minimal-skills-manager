import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_PORT, parseCliArguments } from "../arguments.ts";

describe("parseCliArguments", () => {
  it("defaults to port 4125 and opening the browser", () => {
    assert.deepEqual(parseCliArguments([]), { port: DEFAULT_PORT, open: true });
  });

  it("reads --port", () => {
    assert.equal(parseCliArguments(["--port", "5000"]).port, 5000);
    assert.equal(parseCliArguments(["--port=5001"]).port, 5001);
  });

  it("reads --no-open", () => {
    assert.equal(parseCliArguments(["--no-open"]).open, false);
  });

  for (const value of ["0", "65536", "abc", "12.5", "-1", ""]) {
    it(`rejects --port "${value}"`, () => {
      assert.throws(() => parseCliArguments([`--port=${value}`]), /invalid --port/);
    });
  }

  it("rejects unknown options", () => {
    assert.throws(() => parseCliArguments(["--verbose"]));
  });
});
