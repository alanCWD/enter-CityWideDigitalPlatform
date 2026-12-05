import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { build } from "../build.mjs";
import { missingProductionOrigin } from "../lib/site-env.mjs";

test("a production build that would ship noindex for lack of an origin is an error", () => {
  assert.match(missingProductionOrigin({ environment: "production", origin: null, indexing: "index" }), /ENTER_SITE_ORIGIN/);
  // Deliberate noindex, a known origin and non-production builds keep their behaviour.
  assert.equal(missingProductionOrigin({ environment: "production", origin: null, indexing: "noindex" }), null);
  assert.equal(missingProductionOrigin({ environment: "production", origin: "https://a.example", indexing: "index" }), null);
  assert.equal(missingProductionOrigin({ environment: "preview", origin: null, indexing: "index" }), null);
  assert.equal(missingProductionOrigin({ environment: "development", origin: null, indexing: "index" }), null);
});

const ORIGIN_KEYS = ["ENTER_SITE_ENV", "ENTER_SITE_ORIGIN", "CLOUDFLARE_PROJECT_NAME", "ENTER_SEO_VERIFY"];

function site(t, seo = {}) {
  const scratch = path.resolve(".test-runtime");
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(path.join(scratch, "origin-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(path.join(root, "seo.config.json"), JSON.stringify({ schema_version: 1, site: { name: "A" }, indexing: "index", ...seo }));
  writeFileSync(path.join(root, "i18n.config.json"), JSON.stringify({ fallbackLng: "en", languages: [{ code: "en" }] }));
  return root;
}

function withEnv(t, values) {
  const previous = Object.fromEntries(ORIGIN_KEYS.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  for (const key of ORIGIN_KEYS) delete process.env[key];
  Object.assign(process.env, values);
}

test("build fails before compiling when a production build has no origin", (t) => {
  const root = site(t);
  withEnv(t, { ENTER_SITE_ENV: "production" });
  assert.throws(() => build({ root, quiet: true }), /Production build has no site origin[\s\S]*ENTER_SITE_ORIGIN[\s\S]*site\.origin[\s\S]*"indexing": "noindex"/);
});

test("an origin from a .env file, seo.config.json or an explicit noindex passes the origin preflight", (t) => {
  withEnv(t, { ENTER_SITE_ENV: "production" });
  const fromEnvFile = site(t);
  writeFileSync(path.join(fromEnvFile, ".env.production"), "ENTER_SITE_ORIGIN=https://shop.example\n");
  const fromConfig = site(t, { site: { name: "A", origin: "https://shop.example" } });
  const hidden = site(t, { indexing: "noindex" });
  for (const root of [fromEnvFile, fromConfig, hidden]) {
    // These fixtures are not Next projects, so the compile step itself fails afterwards.
    assert.throws(() => build({ root, quiet: true }), (error) => !/no site origin/.test(error.message));
  }
});

test("preview builds keep their intentional noindex without an origin", (t) => {
  const root = site(t);
  withEnv(t, { ENTER_SITE_ENV: "preview" });
  assert.throws(() => build({ root, quiet: true }), (error) => !/no site origin/.test(error.message));
});
