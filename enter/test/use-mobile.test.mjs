import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { parseHTML } from "linkedom";
import { act, createElement } from "react";
import { renderToString } from "react-dom/server";
import ts from "typescript";

test("mobile hook keeps the SSR hydration frame, observes breakpoint changes and releases its subscription", async t => {
  const scratch = path.resolve(".test-runtime"); mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(path.join(scratch, "mobile-hook-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = readFileSync(new URL("../../src/hooks/use-mobile.tsx", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const moduleFile = path.join(root, "hook.mjs"); writeFileSync(moduleFile, compiled);
  const { useIsMobile } = await import(pathToFileURL(moduleFile));
  const renders = [];
  function Probe() { const mobile = useIsMobile(); renders.push(mobile); return createElement("div", null, mobile ? "mobile" : "desktop"); }
  const html = renderToString(createElement(Probe));
  assert.equal(html, "<div>desktop</div>", "server render does not inspect window");
  const { window } = parseHTML(`<html><body><div id="root">${html}</div></body></html>`);
  const listeners = new Set(); window.innerWidth = 375;
  window.matchMedia = query => {
    assert.equal(query, "(max-width: 767px)");
    return { addEventListener(type, listener) { assert.equal(type, "change"); listeners.add(listener); }, removeEventListener(type, listener) { assert.equal(type, "change"); listeners.delete(listener); } };
  };
  const keys = ["window", "document", "IS_REACT_ACT_ENVIRONMENT"];
  const previous = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  for (const [key, value] of [["window", window], ["document", window.document], ["IS_REACT_ACT_ENVIRONMENT", true]]) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  t.after(() => keys.forEach((key, index) => previous[index] ? Object.defineProperty(globalThis, key, previous[index]) : Reflect.deleteProperty(globalThis, key)));
  const { hydrateRoot } = await import("react-dom/client");
  const container = window.document.getElementById("root");
  const recoverableErrors = []; let app;
  await act(async () => { app = hydrateRoot(container, createElement(Probe), { onRecoverableError(error) { recoverableErrors.push(error); } }); });
  try {
    assert.deepEqual(recoverableErrors, []); assert.deepEqual(renders.slice(0, 2), [false, false]);
    assert.equal(container.textContent, "mobile"); assert.equal(listeners.size, 1);
    await act(async () => { window.innerWidth = 1024; for (const notify of listeners) notify(); });
    assert.equal(container.textContent, "desktop");
    await act(async () => { window.innerWidth = 375; for (const notify of listeners) notify(); });
    assert.equal(container.textContent, "mobile");
  } finally { await act(async () => app.unmount()); }
  assert.equal(listeners.size, 0, "unmount releases the original media subscription");
});
