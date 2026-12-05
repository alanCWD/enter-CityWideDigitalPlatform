import assert from "node:assert/strict";
import { test } from "node:test";
import { markdownUrlPath, resolveSiteOrigin, siteEnvironment, siteIdentity, siteIndexingReasons, VERIFY_ORIGIN } from "../lib/site-env.mjs";
import { parseArgs, remainingRules } from "../seo-check.mjs";

test("environment defaults to preview and accepts production and development", () => {
  assert.equal(siteEnvironment({}), "preview");
  assert.equal(siteEnvironment({ ENTER_SITE_ENV: "Production " }), "production");
  assert.equal(siteEnvironment({ ENTER_SITE_ENV: "development" }), "development");
  assert.equal(siteEnvironment({ ENTER_SITE_ENV: "staging" }), "preview");
});

test("origin priority: platform, seo.config, verify, then the default publish domain", () => {
  const env = { ENTER_SITE_ENV: "production", CLOUDFLARE_PROJECT_NAME: "Abc123", ENTER_SEO_VERIFY: "1" };
  assert.deepEqual(resolveSiteOrigin({ env: { ...env, ENTER_SITE_ORIGIN: "https://shop.example.com/" }, configOrigin: "https://cfg.example" }), {
    origin: "https://shop.example.com",
    source: "platform",
  });
  assert.deepEqual(resolveSiteOrigin({ env, configOrigin: "cfg.example" }), { origin: "https://cfg.example", source: "seo_config" });
  assert.deepEqual(resolveSiteOrigin({ env }), { origin: VERIFY_ORIGIN, source: "verify" });
  assert.deepEqual(resolveSiteOrigin({ env: { ...env, ENTER_SEO_VERIFY: "" } }), { origin: "https://abc123.prod.enter.pro", source: "platform_default" });
  assert.deepEqual(resolveSiteOrigin({ env: { CLOUDFLARE_PROJECT_NAME: "abc" } }), { origin: null, source: null });
});

test("site indexing is a conjunction of environment, origin and the site switch", () => {
  assert.deepEqual(siteIndexingReasons({ environment: "production", origin: "https://a.example", indexing: "index" }), []);
  assert.deepEqual(siteIndexingReasons({ environment: "preview", origin: null, indexing: "noindex" }), ["environment:preview", "origin:unknown", "site:noindex"]);
});

test("path and identity helpers", () => {
  assert.equal(markdownUrlPath("/en/about/"), "/en/about/index.md");
  assert.equal(markdownUrlPath("/en/a"), "/en/a.md");
  assert.deepEqual(siteIdentity({ name: "A", description: "d", locales: { "zh-CN": { name: "甲" } } }, "zh-CN"), { name: "甲", description: "d" });
});

test("seo-check options and --rules verification", () => {
  assert.deepEqual(parseArgs(["--json", "--out=reports/x.json", "--rules=a,b", "plain"]), { json: true, out: "reports/x.json", rules: "a,b" });
  const report = { issues: [{ rule_id: "meta.title.missing" }, { rule_id: "meta.title.missing" }, { rule_id: "semantic.h1.missing" }] };
  assert.deepEqual(remainingRules(report, "meta.title.missing, meta.canonical.missing"), ["meta.title.missing"]);
  assert.deepEqual(remainingRules(report, ""), []);
});

test("the checks judge dist/ with the context it was built with unless ENTER_SITE_ENV is set", async () => {
  const { mkdirSync, mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const { BUILD_CONTEXT_FILE, loadSiteContext } = await import("../lib/site-context.mjs");
  const root = mkdtempSync(path.join(tmpdir(), "enter-ctx-"));
  writeFileSync(path.join(root, "seo.config.json"), JSON.stringify({ site: { name: "A" }, indexing: "index" }));
  writeFileSync(path.join(root, "i18n.config.json"), JSON.stringify({ fallbackLng: "en", languages: [{ code: "en" }] }));
  mkdirSync(path.join(root, "reports", "seo"), { recursive: true });
  writeFileSync(path.join(root, BUILD_CONTEXT_FILE), JSON.stringify({ environment: "production", origin: "https://a.example", origin_source: "platform" }));
  const recorded = loadSiteContext({ root, env: {} });
  assert.deepEqual([recorded.environment, recorded.origin, recorded.indexable], ["production", "https://a.example", true]);
  const explicit = loadSiteContext({ root, env: { ENTER_SITE_ENV: "preview" } });
  assert.deepEqual([explicit.environment, explicit.indexable], ["preview", false]);
  assert.equal(loadSiteContext({ root, env: {}, fromBuild: false }).environment, "preview");
});
