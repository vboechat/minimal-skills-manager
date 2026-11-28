import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { resolveStaticFile } from "../static-files.ts";

const root = join("/", "app", "web");

describe("resolveStaticFile", () => {
  it("serves index.html for the root path", () => {
    assert.equal(resolveStaticFile(root, "/"), join(root, "index.html"));
  });

  it("resolves files inside the web folder", () => {
    assert.equal(resolveStaticFile(root, "/main.js"), join(root, "main.js"));
  });

  for (const pathname of ["/../secret", "/%2e%2e/secret", "/%2e%2e%2fsecret", "/%00", "/%E0%A4%A"]) {
    it(`refuses ${pathname}`, () => {
      assert.equal(resolveStaticFile(root, pathname), undefined);
    });
  }
});
