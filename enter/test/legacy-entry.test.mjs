import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

import { build } from "../build.mjs";
import { withEnter } from "../next.mjs";
import { legacyEntryError } from "../lib/legacy-entry.mjs";

function root(t, files) {
  const scratch = path.resolve(".test-runtime");
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(path.join(scratch, "legacy-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, "seo.config.json"), JSON.stringify({ schema_version: 1, site: { name: "A" }, indexing: "index" }));
  writeFileSync(path.join(dir, "i18n.config.json"), JSON.stringify({ fallbackLng: "en", languages: [{ code: "en" }] }));
  for (const file of files) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), "export default function X() { return null; }\n");
  }
  return dir;
}

test("Vite-style entry files are reported with where pages live", (t) => {
  const dir = root(t, ["src/pages/Index.tsx", "src/pages/lib/helpers.ts", "src/App.tsx", "index.html"]);
  const message = legacyEntryError(dir);
  assert.match(message, /src\/pages\//);
  assert.match(message, /src\/App\.tsx/);
  assert.match(message, /index\.html/);
  assert.match(message, /src\/app\/\(root\)\/<route>\/page\.tsx/);
  assert.match(message, /src\/app\/\[lang\]\/<route>\/page\.tsx/);
  assert.match(message, /src\/seo\/routes\.ts/);
});

test("each Vite habit is detected on its own; a clean App Router tree passes", (t) => {
  for (const file of ["src/pages/Index.tsx", "pages/index.tsx", "src/App.tsx", "index.html"]) {
    assert.ok(legacyEntryError(root(t, [file])), `${file} was not reported`);
  }
  assert.equal(legacyEntryError(root(t, ["src/app/[lang]/page.tsx", "src/components/App.tsx"])), null);
});

test("the protected legacy src/main.tsx of a migrated site stays allowed", (t) => {
  // The migration skill keeps src/main.tsx byte-for-byte as an inactive file.
  assert.equal(legacyEntryError(root(t, ["src/main.tsx"])), null);
});

test("build and the dev server stop before compiling on a Vite-style tree", async (t) => {
  const dir = root(t, ["src/pages/Index.tsx"]);
  const previous = process.env.ENTER_SITE_ENV;
  process.env.ENTER_SITE_ENV = "preview";
  t.after(() => { if (previous === undefined) delete process.env.ENTER_SITE_ENV; else process.env.ENTER_SITE_ENV = previous; });
  assert.throws(() => build({ root: dir, quiet: true }), /src\/app\/\[lang\]\/<route>\/page\.tsx/);
  const cwd = process.cwd;
  process.cwd = () => dir;
  try {
    await assert.rejects(withEnter({})(PHASE_DEVELOPMENT_SERVER, {}), /src\/app\/\[lang\]\/<route>\/page\.tsx/);
  } finally { process.cwd = cwd; }
});
