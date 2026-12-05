import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { createGA4Adapter, trackGA4Event } from "./ga4.ts";
import { createAnalyticsConsentOwner, type AnalyticsConsentSource } from "./consent.ts";
import { installationMarker, readGA4Config } from "./config.ts";
import type { MeasurementWindow } from "./google-tag.ts";

const prepared = {
  version: 1, provider: "google_analytics_4", measurement_id: "G-FIXTURE123", site_hostname: "published.example.test",
  consent: { required: true, purpose: "analytics", source: "site_consent_owner" },
  loader: { reuse_existing: true, allow_duplicate_initialization: false }, config: { send_page_view: false }, installed: false,
};
function source(initial = false) {
  let granted = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => granted,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    set(value: boolean) { granted = value; for (const listener of listeners) listener(); },
    get size() { return listeners.size; },
  };
}
function browser(href = "https://published.example.test/en/?token=do-not-collect#private") {
  const { document } = parseHTML("<!doctype html><html><head><meta name='google-site-verification' content='fixture-token'></head><body></body></html>");
  const cookies: string[] = [];
  Object.defineProperty(document, "cookie", { configurable: true, get: () => "", set: (value: string) => { cookies.push(value); } });
  const storage = new Map<string, string>();
  const window = Object.assign(new EventTarget(), {
    document, location: new URL(href),
    localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => { storage.set(key, value); } },
    setTimeout(callback: () => void, delay: number) { const timer = setTimeout(callback, delay); timer.unref(); return timer; },
    clearTimeout,
  }) as unknown as MeasurementWindow;
  const script = () => document.querySelector("script[src*='googletagmanager.com/gtag/js']");
  const commands = () => (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>) as [string, string, Record<string, unknown>]);
  const events = () => commands().filter(([kind]) => kind === "event");
  const load = () => script()?.dispatchEvent(new document.defaultView.Event("load"));
  const navigate = (path: string) => { Object.assign(window, { location: new URL(path, window.location.href) }); };
  return { window, document, storage, cookies, script, commands, events, load, navigate };
}
const flush = async () => { await new Promise<void>((resolve) => setImmediate(resolve)); };

// This is the exact prepared config consumed by the site, not a live Google destination.
test("installation consumes only explicit public config with exact publish-host marker", () => {
  assert.deepEqual(readGA4Config(JSON.parse(JSON.stringify(prepared))), prepared);
  assert.deepEqual(JSON.parse(installationMarker(prepared)!), { version: 1, measurement_id: prepared.measurement_id, site_hostname: prepared.site_hostname });
  for (const config of [null, { ...prepared, measurement_id: null }, { ...prepared, site_hostname: null }, { ...prepared, api_secret: "unexpected" },
    { ...prepared, measurement_id: "G-a?secret" }, { ...prepared, site_hostname: "https://example.test" }, { ...prepared, site_hostname: "*.example.test" },
    { ...prepared, site_hostname: "published.example.test:443" }, { ...prepared, site_hostname: "localhost" },
    { ...prepared, consent: { ...prepared.consent, required: false } }, { ...prepared, config: { send_page_view: true } }, { ...prepared, installed: true },
    { ...prepared, loader: { reuse_existing: false, allow_duplicate_initialization: true } }]) {
    assert.equal(readGA4Config(config), null);
    assert.equal(installationMarker(config), null);
  }
});

test("default refusal, malformed consent and non-published origins never load or collect", () => {
  const f = browser();
  const consent = source();
  const adapter = createGA4Adapter({ config: prepared, window: f.window, consent });
  adapter.navigate();
  consent.set(false);
  assert.equal(adapter.track("cta_click"), false);
  assert.equal(f.script(), null);
  assert.equal(f.window.gtag, undefined);
  assert.deepEqual(f.commands(), []);
  adapter.dispose();
  for (const href of ["https://preview.enter.pro/en/", "http://published.example.test/", "https://published.example.test:8443/"]) {
    const other = browser(href);
    const blocked = createGA4Adapter({ config: prepared, window: other.window, consent: source(true) });
    assert.equal(blocked.getStatus().state, "wrong_hostname");
    assert.equal(other.script(), null);
    assert.equal(blocked.track("cta_click"), false);
  }
  for (const getSnapshot of [() => "yes", () => { throw new Error("unavailable"); }]) {
    const other = browser();
    createGA4Adapter({ config: prepared, window: other.window, consent: { ...source(), getSnapshot } as unknown as AnalyticsConsentSource });
    assert.equal(other.script(), null);
  }
});

test("grant loads one async nonce-bearing shared tag; explicit pageview strips query and hash", async () => {
  const f = browser();
  const nonce = f.document.createElement("script");
  nonce.nonce = "fixture-csp-nonce";
  nonce.setAttribute("nonce", "fixture-csp-nonce");
  f.document.head.appendChild(nonce);
  const consent = source();
  const adapter = createGA4Adapter({ config: prepared, window: f.window, consent });
  consent.set(true);
  assert.ok(f.script());
  assert.equal((f.script() as unknown as HTMLScriptElement).async, true);
  assert.equal((f.script() as unknown as HTMLScriptElement).nonce, "fixture-csp-nonce");
  assert.match(f.script()!.getAttribute("src")!, /id=G-FIXTURE123$/);
  assert.equal(f.events().length, 0);
  assert.equal(f.window[`ga-disable-${prepared.measurement_id}`], true);
  f.load(); await flush();
  assert.equal(adapter.getStatus().state, "active");
  assert.equal(f.commands().filter(([kind]) => kind === "config").length, 1);
  assert.equal(f.commands().find(([kind]) => kind === "config")![2].send_page_view, false);
  assert.equal(f.events().length, 1);
  assert.deepEqual(f.events()[0], ["event", "page_view", { send_to: prepared.measurement_id, page_location: "https://published.example.test/en/", page_path: "/en/", page_referrer: "" }]);
  assert.equal(f.document.querySelector("meta[name=google-site-verification]")!.getAttribute("content"), "fixture-token");
  adapter.dispose(); await flush();
});

test("revocation during script preload emits no config or events, regrant measures only current route", async () => {
  const f = browser(); const consent = source(true);
  const adapter = createGA4Adapter({ config: prepared, window: f.window, consent });
  consent.set(false);
  f.navigate("/declined/"); adapter.navigate();
  f.load(); await flush();
  assert.equal(f.commands().filter(([kind]) => kind === "config" || kind === "event").length, 0);
  assert.equal(f.window[`ga-disable-${prepared.measurement_id}`], true);
  f.navigate("/accepted/"); consent.set(true); await flush();
  assert.equal(f.events().length, 1);
  assert.equal(f.events()[0][2].page_path, "/accepted/");
  assert.equal(f.document.querySelectorAll("script[src]").length, 1);
  adapter.dispose(); await flush();
});

test("SPA navigation, duplicate mounts and consent updates do not duplicate pageviews", async () => {
  const f = browser(); const consent = source(true);
  const adapter = createGA4Adapter({ config: prepared, window: f.window, consent });
  const duplicate = createGA4Adapter({ config: prepared, window: f.window, consent });
  f.load(); await flush();
  assert.equal(f.events().length, 1);
  adapter.navigate(); duplicate.navigate(); consent.set(true);
  assert.equal(f.events().length, 1);
  f.navigate("/en/products/?key=secret"); adapter.navigate(); duplicate.navigate();
  f.navigate("/en/products/?other=secret#change"); adapter.navigate();
  assert.equal(f.events().length, 2);
  f.navigate("/en/"); duplicate.navigate(); adapter.navigate();
  assert.equal(f.events().length, 3);
  assert.equal(f.commands().filter(([kind]) => kind === "config").length, 1);
  assert.equal(f.commands().filter(([kind]) => kind === "js").length, 1);
  assert.equal(f.document.querySelectorAll("script[src]").length, 1);
  adapter.dispose(); await flush();
  assert.equal(duplicate.getStatus().state, "active");
  duplicate.dispose(); await flush(); assert.equal(consent.size, 0);
});

test("withdrawal disables destination, clears its cookies and drops declined events before resubscription", async () => {
  const f = browser(); const consent = source(true);
  const adapter = createGA4Adapter({ config: prepared, window: f.window, consent }); f.load(); await flush();
  consent.set(false);
  assert.equal(f.window[`ga-disable-${prepared.measurement_id}`], true);
  assert.ok(f.commands().some(([kind, action, params]) => kind === "consent" && action === "update" && params.analytics_storage === "denied"));
  assert.ok(f.cookies.some((cookie) => cookie.startsWith("_ga=; Max-Age=0;")));
  assert.ok(f.cookies.some((cookie) => cookie.startsWith("_ga_FIXTURE123=; Max-Age=0;")));
  f.navigate("/no-consent/"); adapter.navigate();
  assert.equal(adapter.track("cta_click", { event_id: "denied-action" }), false);
  assert.equal(f.events().length, 1);
  consent.set(true); adapter.navigate();
  assert.equal(f.events().length, 2);
  assert.equal(f.events()[1][2].page_path, "/no-consent/");
  assert.equal(f.commands().filter(([kind]) => kind === "config").length, 1);
  adapter.dispose(); await flush();
});

test("revoking one destination keeps another consented destination measuring; regrant restores each", async () => {
  const f = browser(); const first = source(true); const second = source(true);
  const other = { ...prepared, measurement_id: "G-OTHER4567" };
  const a = createGA4Adapter({ config: prepared, window: f.window, consent: first });
  const b = createGA4Adapter({ config: other, window: f.window, consent: second });
  f.load(); await flush();
  const flags = f.window as unknown as Record<string, unknown>;
  const consentUpdates = () => f.commands().filter(([kind, action]) => kind === "consent" && action === "update").map(([, , params]) => params.analytics_storage);
  const sentTo = () => f.events().map(([, , params]) => `${params.send_to} ${params.page_path}`);
  assert.deepEqual(sentTo(), ["G-FIXTURE123 /en/", "G-OTHER4567 /en/"]);

  first.set(false);
  assert.equal(flags["ga-disable-G-FIXTURE123"], true);
  assert.equal(flags["ga-disable-G-OTHER4567"], false);
  assert.ok(!consentUpdates().includes("denied"));
  assert.ok(f.cookies.some((cookie) => cookie.startsWith("_ga_FIXTURE123=; Max-Age=0;")));
  assert.ok(!f.cookies.some((cookie) => cookie.startsWith("_ga=;") || cookie.startsWith("_ga_OTHER4567=;")));
  f.navigate("/en/next/"); a.navigate(); b.navigate();
  assert.deepEqual(sentTo().slice(2), ["G-OTHER4567 /en/next/"]);
  assert.equal(a.track("cta_click"), false);
  assert.equal(b.track("cta_click"), true);
  assert.equal(a.getStatus().state, "waiting_for_consent");
  assert.equal(b.getStatus().state, "active");

  first.set(true);
  assert.equal(flags["ga-disable-G-FIXTURE123"], false);
  assert.equal(sentTo().at(-1), "G-FIXTURE123 /en/next/");
  assert.equal(f.commands().filter(([kind]) => kind === "config").length, 2);

  first.set(false); second.set(false);
  assert.equal(consentUpdates().at(-1), "denied");
  assert.equal(consentUpdates().filter((value) => value === "denied").length, 1);
  assert.ok(f.cookies.some((cookie) => cookie.startsWith("_ga=; Max-Age=0;")));
  assert.ok(f.cookies.some((cookie) => cookie.startsWith("_ga_OTHER4567=; Max-Age=0;")));

  f.navigate("/en/again/"); second.set(true);
  assert.equal(consentUpdates().at(-1), "granted");
  assert.equal(flags["ga-disable-G-FIXTURE123"], true);
  assert.equal(sentTo().at(-1), "G-OTHER4567 /en/again/");
  first.set(true);
  assert.equal(sentTo().at(-1), "G-FIXTURE123 /en/again/");
  a.dispose(); b.dispose(); await flush();
});

test("strict lifecycle remount is deduplicated; final cleanup unsubscribes and prevents delayed delivery", async () => {
  const f = browser(); const consent = source(true);
  const first = createGA4Adapter({ config: prepared, window: f.window, consent }); f.load(); await flush();
  first.dispose();
  const second = createGA4Adapter({ config: prepared, window: f.window, consent }); await flush();
  assert.equal(f.events().length, 1);
  assert.equal(first.track("cta_click"), false);
  second.dispose(); await flush();
  f.navigate("/disposed/"); second.navigate(); consent.set(true);
  assert.equal(f.events().length, 1); assert.equal(consent.size, 0);
  assert.equal(trackGA4Event(f.window, prepared.measurement_id, "cta_click"), false);
  const third = createGA4Adapter({ config: prepared, window: f.window, consent }); await flush();
  assert.equal(f.events().length, 2);
  assert.equal(f.commands().filter(([kind]) => kind === "config").length, 1);
  third.dispose(); await flush();
  const pending = browser();
  const disposed = createGA4Adapter({ config: prepared, window: pending.window, consent: source(true) });
  disposed.dispose(); pending.load(); await flush();
  assert.equal(pending.events().length, 0);
});

test("custom events send to the exact selected destination once per explicit event id, with a bounded safe schema", async () => {
  const f = browser(); const consent = source(true);
  const adapter = createGA4Adapter({ config: prepared, window: f.window, consent }); f.load(); await flush();
  assert.equal(adapter.track("cta_click", { event_id: "click-1", value: 2, currency: "USD" }), true);
  assert.equal(trackGA4Event(f.window, prepared.measurement_id, "cta_click", { event_id: "click-1" }), false);
  assert.equal(adapter.track("page_view"), false);
  assert.equal(adapter.track("google_secret"), false);
  assert.equal(adapter.track(undefined as unknown as string), false);
  assert.equal(adapter.track("cta_click", { email: "no@example.test" } as unknown as { value: number }), false);
  assert.equal(adapter.track("cta_click", { value: Infinity }), false);
  assert.equal(adapter.track("cta_click", { event_id: "has?token" }), false);
  assert.equal(adapter.track("cta_click", { currency: "not-a-currency" }), false);
  assert.equal(f.events().length, 2);
  assert.equal(f.events()[1][2].send_to, prepared.measurement_id);
  assert.ok(!JSON.stringify(f.events()).includes("do-not-collect"));
  adapter.dispose(); await flush();
});

test("existing loaded shared tag with manual config is reused and an automatic legacy config is rejected", async () => {
  for (const automatic of [false, true]) {
    const f = browser(); const consent = source(true);
    const script = f.document.createElement("script"); script.src = "https://www.googletagmanager.com/gtag/js?id=AW-EXISTING"; f.document.head.appendChild(script);
    f.window.dataLayer = [["config", prepared.measurement_id, { send_page_view: automatic }]];
    f.window.gtag = (...args: unknown[]) => { f.window.dataLayer!.push(args); };
    f.window.google_tag_manager = { "AW-EXISTING": {} };
    const adapter = createGA4Adapter({ config: prepared, window: f.window, consent }); await flush();
    assert.equal(f.document.querySelectorAll("script[src]").length, 1);
    assert.equal(f.commands().filter(([kind]) => kind === "config").length, 1);
    assert.equal(f.commands().filter(([kind]) => kind === "js").length, 0);
    assert.equal(f.events().length, automatic ? 0 : 1);
    assert.equal(adapter.getStatus().state, automatic ? "blocked" : "active");
    adapter.dispose(); await flush();
  }
});

test("pending external shared script and explicit site loader callbacks are reused without a second script", async () => {
  const f = browser(); const consent = source(true);
  const existing = f.document.createElement("script"); existing.src = "https://www.googletagmanager.com/gtag/js?id=AW-PENDING"; f.document.head.appendChild(existing);
  const adapter = createGA4Adapter({ config: prepared, window: f.window, consent });
  assert.equal(f.document.querySelectorAll("script[src]").length, 1);
  f.load(); await flush(); assert.equal(f.events().length, 1);
  adapter.dispose(); await flush();
  const other = browser(); let loads = 0;
  const owner = { async load() { loads++; return (...args: unknown[]) => { (other.window.dataLayer ??= []).push(args); }; } };
  const explicit = createGA4Adapter({ config: { ...prepared, consent: { ...prepared.consent, source: "existing_site_consent_manager" } }, window: other.window, consent: source(true), googleTag: owner });
  await flush(); assert.equal(loads, 1); assert.equal(other.script(), null); assert.equal(other.events().length, 1);
  explicit.dispose(); await flush();
});

test("blocked loading remains non-collecting and can retry after consent is revised", async () => {
  const f = browser(); const consent = source(true);
  const adapter = createGA4Adapter({ config: prepared, window: f.window, consent });
  f.script()!.dispatchEvent(new f.document.defaultView.Event("error")); await flush();
  assert.equal(adapter.getStatus().state, "blocked"); assert.equal(f.script(), null); assert.equal(f.events().length, 0);
  consent.set(false); consent.set(true); f.load(); await flush();
  assert.equal(adapter.getStatus().state, "active"); assert.equal(f.events().length, 1);
  assert.equal(f.commands().filter(([kind]) => kind === "js").length, 1);
  adapter.dispose(); await flush();
});

test("broken external readiness, subscriptions and sandbox cookie storage remain fail-closed", async () => {
  const f = browser();
  const adapter = createGA4Adapter({ config: prepared, window: f.window,
    consent: { getSnapshot: () => true, subscribe: () => () => { throw new Error("unavailable unsubscribe"); } },
    googleTag: { load() { throw new Error("unavailable shared owner"); } },
  });
  assert.equal(adapter.getStatus().state, "blocked");
  assert.equal(f.events().length, 0); assert.doesNotThrow(() => adapter.dispose()); await flush();
  const failed = browser();
  createGA4Adapter({ config: prepared, window: failed.window, consent: { getSnapshot: () => true, subscribe() { throw new Error("unavailable CMP"); } } });
  assert.equal(failed.script(), null);
  const sandbox = browser(); const consent = source(true);
  const active = createGA4Adapter({ config: prepared, window: sandbox.window, consent }); sandbox.load(); await flush();
  Object.defineProperty(sandbox.document, "cookie", { set() { throw new Error("unavailable cookie storage"); } });
  assert.doesNotThrow(() => consent.set(false));
  assert.equal(sandbox.window[`ga-disable-${prepared.measurement_id}`], true);
  assert.equal(active.track("cta_click"), false); active.dispose(); await flush();
});

test("site consent persists only an explicit decision and handles cross-tab revocation and cleanup", () => {
  const f = browser();
  const owner = createAnalyticsConsentOwner(prepared.measurement_id, prepared.site_hostname);
  const stop = owner.mount(f.window);
  assert.equal(owner.getSnapshot(), false); assert.equal(owner.getDecision(), "unknown"); assert.equal(f.storage.size, 0);
  owner.setDecision("granted"); assert.equal(owner.getSnapshot(), true); assert.equal(f.storage.size, 1);
  const second = createAnalyticsConsentOwner(prepared.measurement_id, prepared.site_hostname);
  const stopSecond = second.mount(f.window); assert.equal(second.getSnapshot(), true);
  const key = [...f.storage.keys()][0];
  const event = new Event("storage"); Object.assign(event, { key, newValue: JSON.stringify({ version: 1, measurement_id: prepared.measurement_id, site_hostname: prepared.site_hostname, decision: "denied" }) });
  f.window.dispatchEvent(event); assert.equal(owner.getSnapshot(), false); assert.equal(second.getDecision(), "denied");
  const other = createAnalyticsConsentOwner("G-ANOTHER123", prepared.site_hostname); const stopOther = other.mount(f.window);
  assert.equal(other.getDecision(), "unknown");
  stop(); stop(); stopSecond(); stopOther();
  owner.setDecision("granted"); f.window.dispatchEvent(event); assert.equal(owner.getSnapshot(), true);
});
