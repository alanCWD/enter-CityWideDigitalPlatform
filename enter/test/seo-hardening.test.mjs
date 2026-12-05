import assert from "node:assert/strict";
import { test } from "node:test";
import { sitemapUrls } from "../lib/seo/dom.mjs";
import { structuredDataCheck } from "../lib/seo/checks/structured-data.mjs";

const document = { querySelectorAll: () => [], querySelector: () => null, body: { textContent: "A public product" } };

function report(jsonLd) {
  const issues = [];
  const add = (rule, extra = {}) => issues.push({ rule, ...extra });
  structuredDataCheck.page({ head: { jsonLd }, document }, { origin: "https://s.example" }, {}, add);
  return issues;
}

test("sitemap loc entities are decoded before comparison", () => {
  assert.deepEqual(
    sitemapUrls('<urlset><url><loc>https://s.example/search?a=1&amp;b=2</loc></url></urlset>'),
    ["https://s.example/search?a=1&b=2"],
  );
  assert.deepEqual(sitemapUrls('<urlset><url><loc>https://s.example/&#25253;/</loc></url></urlset>'), ["https://s.example/报/"]);
});

test("a top-level JSON-LD array is valid syntax", () => {
  const issues = report([JSON.stringify([{ "@context": "https://schema.org", "@type": "Organization", name: "S" }])]);
  assert.equal(issues.filter((issue) => issue.rule === "structured_data.type_missing").length, 0);
});

test("inherited object keys are not treated as schema types", () => {
  const issues = report([JSON.stringify({ "@context": "https://schema.org", "@type": "constructor" })]);
  assert.equal(issues.filter((issue) => issue.rule === "structured_data.eligibility").length, 0);
});
