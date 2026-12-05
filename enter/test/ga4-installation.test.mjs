import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { parseHTML } from "linkedom";
import { createElement, act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { trackGA4Event } from "../../src/lib/measurement/ga4.ts";
import { assertMeasurementRootLayouts } from "./helpers/measurement-layouts.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const prepared = {
  version: 1, provider: "google_analytics_4", measurement_id: "G-FIXTURE123", site_hostname: "published.example.test",
  consent: { required: true, purpose: "analytics", source: "site_consent_owner" },
  loader: { reuse_existing: true, allow_duplicate_initialization: false }, config: { send_page_view: false }, installed: false,
};

test("real template head consumes prepared config; consent UI accepts, refuses and revises actual adapter state", async () => {
  const dir = path.join(root, ".test-runtime", `ga4-installation-${process.pid}`);
  await mkdir(dir, { recursive: true });
  const globals = new Map(["window", "document", "navigator", "IS_REACT_ACT_ENVIRONMENT", "__enterGa4FixtureWindow"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  let reactRoot;
  try {
    async function component(name, transform = (source) => source) {
      const file = path.join(root, "src/components/measurement", `${name}.tsx`);
      const source = transform(await readFile(file, "utf8"));
      const result = ts.transpileModule(source, { fileName: file, compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } });
      const output = path.join(dir, `${name}.mjs`);
      await writeFile(output, result.outputText);
      return import(pathToFileURL(output).href);
    }
    const disabled = JSON.parse(await readFile(path.join(root, "enter.ga4.json"), "utf8"));
    const { GoogleAnalyticsHead } = await component("google-analytics-head", (source) => source
      .replace('import installation from "../../../enter.ga4.json";', `const installation = ${JSON.stringify(disabled)};`)
      .replace('"../../lib/measurement/config"', JSON.stringify(pathToFileURL(path.join(root, "src/lib/measurement/config.ts")).href)));
    const html = renderToStaticMarkup(createElement("head", null,
      createElement("meta", { name: "google-site-verification", content: "preserve-gsc-token" }), createElement(GoogleAnalyticsHead, { config: prepared })));
    const marker = parseHTML(`<html>${html}<body></body></html>`).document;
    assert.deepEqual(JSON.parse(marker.querySelector('meta[name="enter-ga4-installation"]').getAttribute("content")), { version: 1, measurement_id: prepared.measurement_id, site_hostname: prepared.site_hostname });
    assert.equal(marker.querySelector('meta[name="google-site-verification"]').getAttribute("content"), "preserve-gsc-token");
    assert.equal(marker.querySelectorAll("script").length, 0);
    assert.equal(renderToStaticMarkup(createElement(GoogleAnalyticsHead, { config: { ...prepared, measurement_id: null } })), "");
    assert.equal(renderToStaticMarkup(createElement(GoogleAnalyticsHead)), "");

    await component("analytics-consent");
    const { window, document } = parseHTML("<!doctype html><html><head></head><body><div id='site-root'></div></body></html>");
    for (const [key, value] of [["window", window], ["document", document], ["navigator", { userAgent: "local-fixture" }], ["IS_REACT_ACT_ENVIRONMENT", true]]) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    const localStorage = new Map();
    const browser = Object.assign(new EventTarget(), {
      document, location: new URL("https://published.example.test/en/?token=excluded"),
      localStorage: { getItem: (key) => localStorage.get(key) ?? null, setItem: (key, value) => localStorage.set(key, value) },
      setTimeout(fn, delay) { const timer = setTimeout(fn, delay); timer.unref(); return timer; }, clearTimeout,
    });
    globalThis.__enterGa4FixtureWindow = browser;
    await writeFile(path.join(dir, "navigation.mjs"), `import { useSyncExternalStore } from "react";
      let pathname = "/en/"; const listeners = new Set();
      const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
      export function usePathname() { return useSyncExternalStore(subscribe, () => pathname, () => pathname); }
      export function navigate(next) { pathname = next; for (const listener of listeners) listener(); }`);
    const navigation = await import(pathToFileURL(path.join(dir, "navigation.mjs")).href);
    const { GoogleAnalyticsClient } = await component("google-analytics-client", (source) => {
      let result = source.replace('import installation from "../../../enter.ga4.json";', `const installation = ${JSON.stringify(prepared)};`)
        .replace('"next/navigation"', '"./navigation.mjs"')
        .replace('"./analytics-consent"', '"./analytics-consent.mjs"').replace('import "./measurement.css";', "");
      for (const name of ["config", "consent", "ga4", "google-tag"]) result = result.replaceAll(`"../../lib/measurement/${name}"`, JSON.stringify(pathToFileURL(path.join(root, `src/lib/measurement/${name}.ts`)).href));
      return `const window = globalThis.__enterGa4FixtureWindow;\n${result}`;
    });
    const { createRoot } = await import("react-dom/client");
    reactRoot = createRoot(document.getElementById("site-root"));
    await act(async () => { reactRoot.render(createElement(GoogleAnalyticsClient)); });
    const click = async (label) => {
      const button = [...document.querySelectorAll("button")].find((item) => item.textContent === label);
      assert.ok(button, `Missing accessible control: ${label}`);
      await act(async () => { button.dispatchEvent(new window.Event("click", { bubbles: true })); });
    };
    assert.ok(document.querySelector('[role="region"][aria-labelledby="enter-analytics-title"]'));
    assert.equal(document.querySelectorAll("input[type=checkbox]").length, 0);
    assert.equal(document.querySelectorAll("script[src]").length, 0);
    await click("Refuse analytics");
    assert.equal(document.querySelector('[role="status"]').textContent, "Analytics refused.");
    assert.equal(document.querySelectorAll("script[src]").length, 0);
    await click("Change analytics preferences");
    await click("Accept analytics");
    assert.equal(document.querySelector('[role="status"]').textContent, "Analytics accepted.");
    assert.equal(document.querySelectorAll("script[src]").length, 1);
    await act(async () => { document.querySelector("script[src]").dispatchEvent(new window.Event("load")); });
    const events = () => (browser.dataLayer ?? []).map((entry) => Array.from(entry)).filter(([kind]) => kind === "event");
    assert.equal(events().length, 1);
    await act(async () => { browser.location = new URL("https://published.example.test/next/?token=excluded"); navigation.navigate("/next/"); });
    await act(async () => { navigation.navigate("/next/"); });
    assert.equal(events().length, 2);
    assert.equal(events()[1][2].page_path, "/next/");
    await click("Change analytics preferences");
    await click("Refuse analytics");
    assert.equal(browser[`ga-disable-${prepared.measurement_id}`], true);
    assert.equal(trackGA4Event(browser, prepared.measurement_id, "cta_click"), false);
    await act(async () => { browser.location = new URL("https://published.example.test/declined/"); navigation.navigate("/declined/"); });
    assert.equal(events().length, 2);
    assert.equal(document.querySelector('[role="status"]').textContent, "Analytics refused.");
    const css = await readFile(path.join(root, "src/components/measurement/measurement.css"), "utf8");
    assert.match(css, /var\(--background/);
    assert.match(css, /@media \(max-width: 30rem\)/);
    await assertMeasurementRootLayouts(root);
  } finally {
    if (reactRoot) await act(async () => { reactRoot.unmount(); });
    await new Promise((resolve) => setImmediate(resolve));
    for (const [key, descriptor] of globals) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
    await rm(dir, { recursive: true, force: true });
  }
});
