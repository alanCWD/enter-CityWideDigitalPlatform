import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

test("pnpm is pinned to the sandbox image version and runs only the needed build scripts", () => {
  // The backend codesandbox image runs pnpm 10.34.5; the same pin avoids a version switch.
  assert.equal(manifest.packageManager, "pnpm@10.34.5");
  // better-sqlite3 (SEOmator) has no prebuilt binding without its install script.
  // esbuild, workerd and unrs-resolver resolve their platform packages at runtime;
  // rclone.js only downloads a binary for OpenNext's unused remote R2 cache upload.
  assert.deepEqual(manifest.pnpm?.onlyBuiltDependencies, ["better-sqlite3"]);
  assert.deepEqual(manifest.pnpm?.ignoredBuiltDependencies, ["esbuild", "rclone.js", "unrs-resolver", "workerd"]);
});

test("SEOmator's better-sqlite3 has its native binding", () => {
  // Resolve from SEOmator's own directory (its exports hide package.json).
  const seomator = new URL("../../node_modules/@seomator/seo-audit/package.json", import.meta.url);
  const Database = createRequire(realpathSync(seomator))("better-sqlite3");
  const db = new Database(":memory:");
  try {
    assert.equal(db.prepare("select 1 as one").get().one, 1);
  } finally {
    db.close();
  }
});
