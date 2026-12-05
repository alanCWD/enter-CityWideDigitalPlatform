import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants.js";

import { build } from "../build.mjs";
import { withEnter } from "../next.mjs";
import { publicLinkError } from "../lib/public-links.mjs";

function project(t) {
  const scratch = path.resolve(".test-runtime");
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(path.join(scratch, "public-links-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, "seo.config.json"), JSON.stringify({ schema_version: 1, site: { name: "A" }, indexing: "index" }));
  writeFileSync(path.join(dir, "i18n.config.json"), JSON.stringify({ fallbackLng: "en", languages: [{ code: "en" }] }));
  mkdirSync(path.join(dir, "public", "images"), { recursive: true });
  writeFileSync(path.join(dir, "public", "images", "logo.svg"), "<svg/>");
  return dir;
}

const MESSAGE = /public\/leak\.txt is a symbolic link.*copies the link target into the published site.*Replace each link with a regular file/s;

test("a clean public/ tree passes", (t) => {
  assert.equal(publicLinkError(project(t)), null);
});

test("public/ symlinks are named, including links inside the project and in nested folders", (t) => {
  const dir = project(t);
  writeFileSync(path.join(dir, ".env"), "SECRET=1\n");
  symlinkSync(path.join(dir, ".env"), path.join(dir, "public", "images", "env.txt"));
  symlinkSync(path.join(dir, "src-missing"), path.join(dir, "public", "dangling"));
  const message = publicLinkError(dir);
  assert.match(message, /public\/images\/env\.txt/);
  assert.match(message, /public\/dangling/);
});

test("a public/ directory that is itself a link is rejected", (t) => {
  const dir = project(t);
  const outside = mkdtempSync(path.join(path.dirname(dir), "outside-"));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  rmSync(path.join(dir, "public"), { recursive: true });
  symlinkSync(outside, path.join(dir, "public"));
  assert.match(publicLinkError(dir), /public is a symbolic link/);
});

test("build and withEnter stop before compiling when public/ links to a host file", async (t) => {
  const dir = project(t);
  symlinkSync("/etc/hosts", path.join(dir, "public", "leak.txt"));
  const previous = process.env.ENTER_SITE_ENV;
  process.env.ENTER_SITE_ENV = "preview";
  t.after(() => { if (previous === undefined) delete process.env.ENTER_SITE_ENV; else process.env.ENTER_SITE_ENV = previous; });
  assert.throws(() => build({ root: dir, quiet: true }), MESSAGE);
  const cwd = process.cwd;
  process.cwd = () => dir;
  try {
    for (const phase of [PHASE_PRODUCTION_BUILD, PHASE_DEVELOPMENT_SERVER]) {
      await assert.rejects(withEnter({})(phase, {}), MESSAGE);
    }
  } finally { process.cwd = cwd; }
});
