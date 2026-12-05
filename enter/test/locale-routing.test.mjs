import assert from "node:assert/strict";
import { test } from "node:test";
import { appPagePath, prefixedLanguages } from "../lib/site-env.mjs";
import { hreflangCheck } from "../lib/seo/checks/metadata.mjs";
import { localeFromPath } from "../lib/seo/dom.mjs";

test("alternate checks use the actual unprefixed default URL and keep legacy routes prefixed", () => {
  const ctx = { defaultLocaleAtRoot: true, languages: ["zh-CN", "en"], fallbackLanguage: "zh-CN" };
  assert.deepEqual(prefixedLanguages(ctx), ["en"]);
  assert.equal(localeFromPath("/about/", ctx), "zh-CN");
  assert.equal(localeFromPath("/en/about/", ctx), "en");
  assert.equal(localeFromPath("/zh-CN/about/", { ...ctx, defaultLocaleAtRoot: false }), "zh-CN");
  assert.equal(appPagePath("zh-CN", "/about/", ctx), "/about/");
  const issues = [];
  const page = { head: { alternates: { en: "https://site.test/en/about/" } }, path: "/en/about/", shouldIndex: true };
  const add = (...args) => issues.push(args);
  hreflangCheck.page(page, ctx, { noindexPaths: new Set() }, add);
  assert.deepEqual(issues.splice(0), [["meta.hreflang.incomplete", { evidence: "zh-CN" }]]);
  hreflangCheck.page(page, ctx, { noindexPaths: new Set(["/about"]) }, add);
  assert.deepEqual(issues, []);
});
