import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLanguageLinks, switchLanguagePath } from "./language-links.ts";

const options = [
  { value: "en", label: "English" },
  { value: "zh-CN", label: "简体中文" },
];
const supported = options.map((option) => option.value);

test("switchLanguagePath swaps the locale prefix and keeps the page", () => {
  assert.equal(switchLanguagePath("/en/about/", "zh-CN", supported), "/zh-CN/about/");
  assert.equal(switchLanguagePath("/zh-CN/a/b/", "en", supported), "/en/a/b/");
});

test("switchLanguagePath always ends with a trailing slash", () => {
  assert.equal(switchLanguagePath("/en", "zh-CN", supported), "/zh-CN/");
  assert.equal(switchLanguagePath("/en/about", "zh-CN", supported), "/zh-CN/about/");
});

test("switchLanguagePath falls back to the language home for unlocalized paths", () => {
  assert.equal(switchLanguagePath("/", "en", supported), "/en/");
  assert.equal(switchLanguagePath("/unknown/page/", "zh-CN", supported), "/zh-CN/");
});

test("buildLanguageLinks lists every language, marks the current one and keeps each page's own URL", () => {
  const links = buildLanguageLinks("/en/about/", "en", options);
  assert.deepEqual(links, [
    { code: "en", label: "English", href: "/en/about/", current: true },
    { code: "zh-CN", label: "简体中文", href: "/zh-CN/about/", current: false },
  ]);
});

test("opt-in languages preserve the unprefixed default page and its nested routes", () => {
  const routing = { defaultLocaleAtRoot: true, fallbackLanguage: "zh-CN" };
  assert.equal(switchLanguagePath("/", "en", supported, routing), "/en/");
  assert.equal(switchLanguagePath("/en/", "zh-CN", supported, routing), "/");
  assert.equal(switchLanguagePath("/docs/setup/", "en", supported, routing), "/en/docs/setup/");
  assert.equal(switchLanguagePath("/en/docs/setup/", "zh-CN", supported, routing), "/docs/setup/");
});

test("buildLanguageLinks supports more than two languages", () => {
  const three = [...options, { value: "ja", label: "日本語" }];
  const links = buildLanguageLinks("/ja/menu/", "ja", three);
  assert.deepEqual(
    links.map((link) => [link.code, link.href, link.current]),
    [
      ["en", "/en/menu/", false],
      ["zh-CN", "/zh-CN/menu/", false],
      ["ja", "/ja/menu/", true],
    ],
  );
});
