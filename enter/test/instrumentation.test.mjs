import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import {
  DEFAULT_EDITOR_ORIGINS,
  buildPreviewInstrumentationScript,
  editorOrigins,
  previewInstrumentationScript,
} from "../preview/instrumentation.mjs";

class FakeSocket {
  constructor(url) {
    this.url = url;
    this.listeners = [];
    FakeSocket.instances.push(this);
  }
  addEventListener(type, listener) {
    if (type === "message") this.listeners.push(listener);
  }
  emit(message) {
    for (const listener of this.listeners) listener({ data: JSON.stringify(message) });
  }
}
FakeSocket.instances = [];

function load(script = previewInstrumentationScript) {
  const events = [];
  const listeners = {};
  const headNodes = [];
  const window = {
    location: { href: "https://p1.live-preview.enter.pro/en" },
    addEventListener: (type, fn) => ((listeners[type] ||= []).push(fn)),
    removeEventListener: () => {},
    dispatchEvent: (event) => events.push(event.detail.trigger),
    WebSocket: FakeSocket,
  };
  const context = {
    window,
    console: { error() {}, warn() {} },
    document: { head: { appendChild: (node) => headNodes.push(node.textContent) }, createElement: () => ({}) },
    URL,
    Proxy,
    Reflect,
    CustomEvent: class {
      constructor(type, init) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    Date,
    JSON,
    String,
    Array,
    Object,
  };
  vm.runInNewContext(script, context);
  return { window, events, listeners, headNodes };
}

test("maps Next.js HMR messages to enter:preview-update", () => {
  const { window, events } = load();
  assert.equal(window.__enterPreviewInstrumentation__, true);
  const hmr = new window.WebSocket("wss://p1.live-preview.enter.pro/_next/hmr?id=x");
  const other = new window.WebSocket("wss://example.com/socket");
  hmr.emit({ type: "sync", errors: [] });
  hmr.emit({ type: "serverComponentChanges" });
  hmr.emit({ type: "built", errors: [] });
  hmr.emit({ type: "built", errors: [{ message: "boom" }] });
  other.emit({ type: "built", errors: [] });
  hmr.emit({ type: "unknown" });
  assert.deepEqual(events, ["build-start", "build-end", "build-error"]);
  assert.equal(window.__enterPreviewUpdate__.trigger, "build-error");
});

test("only accepts inject-script from the editor parent window", () => {
  const { window, listeners, headNodes } = load();
  const injected = headNodes;
  window.parent = { postMessage() {} };
  const message = { type: "inject-script", script: "window.__injected__ = 1" };
  // 非父窗口、外部来源、缺来源都必须被拒绝
  listeners.message[0]({ data: message, origin: "https://enter.pro", source: { name: "other" } });
  listeners.message[0]({ data: message, origin: "https://evil.example", source: window.parent });
  listeners.message[0]({ data: message, origin: "null", source: window.parent });
  assert.deepEqual(injected, []);
  // 编辑器父窗口被接受
  listeners.message[0]({ data: message, origin: "https://enter.pro", source: window.parent });
  assert.deepEqual(injected, ["window.__injected__ = 1"]);
});

test("buffers early errors for the sandbox collector", () => {
  const { window, listeners } = load();
  listeners.error[0]({ target: window, message: "boom", error: new Error("boom") });
  listeners.unhandledrejection[0]({ reason: "nope" });
  assert.equal(window.__earlyErrors__.length, 2);
  assert.equal(window.__earlyErrors__[0].type, "error");
  assert.equal(window.__earlyErrors__[1].type, "unhandledrejection");
});

// Published sites, snapshot previews and live previews are user-controlled
// origins: any of them can iframe a victim preview and post `inject-script`.
const USER_CONTENT_ORIGINS = [
  "https://0af14102d01e433aa0b97fd7058ff963.prod.enter.pro",
  "https://93f9f77db51642808bf7455ceb4010cb-latest.preview.enter.pro",
  "https://6bdc124d2cb94632b8eb9da72c754346-latest.preview.enterapp.pro",
  "https://46e5550945cd4f9faceda51a38ee9e10-turn2.preview.enter.pro",
  "https://p1.live-preview.enter.pro",
  "https://p1.preview-beta.enterapp.pro",
  "https://p1-preview.dev.knoffice.tech",
  "https://attacker.pages.dev",
  "https://evil.converge.ai",
  "https://evil.knoffice.tech",
  "https://enter.pro.evil.example",
  "https://enter.converge.ai.evil.example",
  "http://enter.converge.ai",
  "http://enter.pro",
  "http://localhost.evil.example",
  "ftp://localhost",
  "null",
  "",
];
const EDITOR_ORIGINS = [
  "https://enter.converge.ai",
  "https://beta.enter.converge.ai",
  "https://enter.pro",
  "https://www.enter.pro",
  "https://beta.enter.pro",
  "https://converge-app.dev.knoffice.tech",
  "https://codia-web.preview.dev.knoffice.tech",
  "http://localhost:3000",
  "https://localhost",
  "http://127.0.0.1:5173",
  "http://[::1]:8080",
];

function injected(script, origin) {
  const { window, listeners, headNodes } = load(script);
  window.parent = { postMessage() {} };
  listeners.message[0]({ data: { type: "inject-script", script: "x" }, origin, source: window.parent });
  return headNodes.length === 1;
}

test("inject-script rejects user-content and non-https origins", () => {
  for (const origin of USER_CONTENT_ORIGINS) {
    assert.equal(injected(previewInstrumentationScript, origin), false, `accepted ${origin}`);
  }
});

test("inject-script accepts only the exact editor origins and loopback", () => {
  for (const origin of EDITOR_ORIGINS) {
    assert.equal(injected(previewInstrumentationScript, origin), true, `rejected ${origin}`);
  }
});

test("ENTER_EDITOR_ORIGINS replaces the editor list with exact https origins only", () => {
  assert.deepEqual(editorOrigins({}), DEFAULT_EDITOR_ORIGINS);
  assert.deepEqual(editorOrigins({ ENTER_EDITOR_ORIGINS: " " }), DEFAULT_EDITOR_ORIGINS);
  const origins = editorOrigins({
    ENTER_EDITOR_ORIGINS: "https://editor.example/, http://editor.example, https://*.example, https://a.pages.dev, https://x.prod.enter.pro, https://ok.example:8443",
  });
  assert.deepEqual(origins, ["https://editor.example", "https://ok.example:8443"]);
  const script = buildPreviewInstrumentationScript(origins);
  assert.equal(injected(script, "https://editor.example"), true);
  assert.equal(injected(script, "https://ok.example:8443"), true);
  assert.equal(injected(script, "https://enter.converge.ai"), false);
  assert.equal(injected(script, "http://localhost:3000"), true);
  // A list that keeps nothing valid falls back to the safe defaults, never to "any".
  assert.deepEqual(editorOrigins({ ENTER_EDITOR_ORIGINS: "https://*.enter.pro" }), DEFAULT_EDITOR_ORIGINS);
});
