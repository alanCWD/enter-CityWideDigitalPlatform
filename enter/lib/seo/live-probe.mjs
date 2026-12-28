import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Cdp, findChrome, launchChrome } from "../cdp.mjs";
import { canonicalAuditPath, sameDisplayURL } from "./audit-path.mjs";
import { PAINT_WINDOW_MS, readFirstScreen } from "./first-screen.mjs";
import { inspectContent } from "./client-page-probe.mjs";
import { liveReader, liveScope } from "./live-http.mjs";
import { documentSignals, liveTransport } from "./live-transport.mjs";

const pending = () => ({ status: "unconfirmed", issues: [] });
const timed = (signal, ms) => AbortSignal.any([signal, AbortSignal.timeout(ms)].filter(Boolean));

function publicPaths(values, scope) {
  const paths = new Set();
  for (const value of values) {
    if (paths.size >= 1024) break;
    try {
      const url = new URL(value, scope.origin);
      if (value !== url.pathname && value !== url.href) continue;
      scope.authorize(url);
      paths.add(url.pathname);
    } catch { /* A document link is not an authority grant. */ }
  }
  return [...paths];
}

// robots and XML indexes are discovery hints, never a grant to another site.
// Read at most four maps, including the conventional path under the grant.
export async function fetchLiveSitemap({ origin, mounts = [], signal }) {
  const paths = new Set();
  try {
    const scope = liveScope(origin, mounts), deadline = timed(signal, 8000);
    const { read } = liveReader(scope, deadline);
    const base = origin + (mounts[0] || "");
    const queue = new Set([base + "/sitemap.xml", base + "/robots.txt"]);
    function add(value) {
      if (queue.size >= 5) return;
      try {
        const url = new URL(value, origin);
        scope.authorize(url);
        if (url.href === value || url.pathname === value) queue.add(url.href);
      } catch { /* Ignore unverifiable listings. */ }
    }
    for (const location of queue) {
      if (deadline.aborted || paths.size >= 1024) break;
      try {
        let url = new URL(location);
        for (let hop = 0; hop <= 3; hop++) {
          const { status, headers, body } = await read(url, "GET", "document");
          if ([301, 302, 303, 307, 308].includes(status) && headers.location) {
            url = new URL(headers.location, url);
            continue;
          }
          if (status !== 200 || headers["cf-mitigated"] || body.length > 1024 * 1024) break;
          const text = body.toString("utf8");
          if (location === base + "/robots.txt") {
            for (const match of text.matchAll(/^[ \t]*sitemap:[ \t]*(\S{1,2048})/gim)) add(match[1]);
            break;
          }
          const root = /^\s*(?:<\?xml[^>]*>\s*)?<(urlset|sitemapindex)(?:\s|>)/i.exec(text)?.[1];
          if (!root) break;
          const links = [];
          for (const match of text.matchAll(/<loc>\s*([^<\s]{1,2048})\s*<\/loc>/gi)) {
            const link = match[1].replaceAll("&amp;", "&");
            if (root.toLowerCase() === "sitemapindex") add(link);
            else links.push(link);
            if (links.length >= 2048) break;
          }
          for (const path of publicPaths(links, scope)) if (paths.size < 1024) paths.add(path);
          break;
        }
      } catch { /* Continue with other authorized listings. */ }
    }
  } catch { /* Invalid grant or unavailable network. */ }
  return [...paths];
}

// Runs in a fresh isolated world. The host receives no text, form values,
// query strings, scripts, or fragments.
function rendered(content, flags) {
  const root = document.querySelector('main, [role="main"]') || document.body;
  const blank = content !== "readable" && document.readyState === "complete" && root && !root.innerText.trim() &&
    !root.querySelector('img,svg,video,iframe,input,canvas,button,[aria-busy="true"],[role="progressbar"],[class*="skeleton" i],.animate-pulse,.spinner');
  const links = [];
  for (const link of document.links) {
    if (links.length >= 1024) break;
    if (link.origin === location.origin && !link.search && !link.hash && link.pathname?.length <= 2048 &&
        link.getClientRects().length && !link.closest('[hidden],[inert],[aria-hidden="true"]')) links.push(link.pathname);
  }
  return { ...flags, content, blank, links };
}

function verdict(state, rendered, start, mounts) {
  const result = pending(), doc = state.document, final = state.destination ?? state.url;
  if (state.firstStatus) result.http_status = state.firstStatus;
  if (doc && doc.status !== state.firstStatus) result.final_status = doc.status;
  if (final.pathname !== start.pathname || final.origin !== start.origin) result.final_path = final.pathname;
  if (final.origin !== start.origin) result.final_origin = final.origin;
  if (state.redirect) result.issues.push("redirect");
  if (state.challenge || rendered?.challenge) {
    result.status = "challenge";
    result.issues.push("challenge");
    return result;
  }
  if (state.blockedRedirect || state.redirect && !rendered) return { ...result, status: "redirect" };
  if (!doc) return result;
  if (doc.status === 401 || doc.status === 403) return { ...result, status: "restricted" };
  if (doc.status === 404) result.issues.push("http_404");
  else if (doc.status >= 400) result.issues.push("http_error");
  if (doc.noindex || rendered?.robots) result.issues.push("noindex");
  const indexing = result.issues.includes("http_404") || result.issues.includes("noindex");
  const settled = rendered?.content === "settling" && !state.dataBlocked && !state.startupError;
  const readable = (rendered?.content === "readable" || settled) && doc.html &&
    (doc.status === 200 || (doc.status === 404 && !state.dataBlocked));
  // A dependency rejected by the observer is not evidence of a broken page.
  // Preserve the document's own status and robots observations either way.
  if (!state.unavailable && (!state.dataBlocked || readable)) {
    if (state.startupError) result.issues.push("load_error");
    if (readable) {
      result.readable = true;
      const links = publicPaths(rendered.links, liveScope(state.url.origin, mounts));
      if (links.length) result.links = links;
    }
  }
  if (doc.empty || (rendered?.blank && !state.dataBlocked && !state.unavailable)) result.issues.push("blank");
  if (result.issues.some(issue => ["load_error", "blank", "http_error"].includes(issue))) result.status = "broken";
  else if (indexing) result.status = "index_issue";
  else if (result.readable) result.status = "ok";
  return result;
}

export async function observeLivePage({ chrome, transport, signal, mounts, onPaint }) {
  if (!chrome) return pending();
  const state = transport.evidence, start = state.url;
  const deadline = timed(signal, 15000);
  let browser, cdp, cancel, last;
  async function navigate() {
    cdp = await Cdp.connect(browser.endpoint);
    if (deadline.aborted) { cdp.close(); return; }
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (name, args) => cdp.send(name, args, sessionId);
    await send("Page.enable");
    const ready = new Promise(resolve => cdp.on(({ method, sessionId: id }) => {
      if (id === sessionId && method === "Page.domContentEventFired") resolve();
    }));
    const began = performance.now();
    const navigation = await send("Page.navigate", { url: start.href });
    if (navigation.errorText || state.challenge || state.blockedRedirect || [401, 403].includes(state.document?.status)) return;
    await ready;
    const expression = "(" + rendered.toString() + ")((" + inspectContent.toString() + ")(null," + (state.document?.status === 200) + "),(" + documentSignals.toString() + ")(document))";
    // Allow delayed data without waiting for background network activity.
    const waits = [900, 900, 1500, 1800, 2500];
    let finishing = false;
    while (waits.length) {
      const ms = waits.shift();
      await delay(ms, undefined, { signal: deadline });
      const { frameTree } = await send("Page.getFrameTree");
      const current = new URL(frameTree.frame.url);
      // A history update may add filters or anchors without changing the
      // route. Never forward these values or include them in the report.
      if (!sameDisplayURL(current.origin + current.pathname, current.href + (frameTree.frame.urlFragment || ""))) {
        state.redirect = state.blockedRedirect = true;
        return;
      }
      if (current.origin === state.url.origin && current.pathname === state.url.pathname) {
        current.search = "";
        current.hash = "";
      }
      if (!transport.move(current)) return;
      const { executionContextId } = await send("Page.createIsolatedWorld", { frameId: frameTree.frame.id, worldName: "enter-live-check" });
      const { result } = await send("Runtime.evaluate", { expression, contextId: executionContextId, returnByValue: true });
      last = result?.value;
      if (last?.challenge) return;
      if (last?.content === "readable") {
        if (!onPaint || state.document?.status !== 200) return;
        const remaining = PAINT_WINDOW_MS - (performance.now() - began);
        if (!finishing && remaining > 1) {
          // Re-check the final frame and access after the paint window. A
          // delayed redirect must not donate its timing to the original URL.
          waits.splice(0, waits.length, remaining);
          finishing = true;
          continue;
        }
        onPaint(await readFirstScreen(send, frameTree.frame, navigation.loaderId));
        return;
      }
      if (ms >= 1500 && (state.dataBlocked || state.startupError)) return;
    }
  }
  try {
    deadline.throwIfAborted();
    browser = await launchChrome(chrome, { proxyOrigin: transport.origin, spki: transport.spki, defaultGraphics: true });
    deadline.throwIfAborted();
    const expired = new Promise(resolve => {
      cancel = () => resolve();
      deadline.addEventListener("abort", cancel, { once: true });
    });
    await Promise.race([navigate(), expired]);
    return verdict(state, deadline.aborted ? null : last, start, mounts);
  } catch {
    return verdict(state, null, start, mounts);
  } finally {
    if (cancel) deadline.removeEventListener("abort", cancel);
    cdp?.close();
    await browser?.close();
  }
}

export async function probeLiveRoute({ root, origin, origins = [], mounts = [], supabaseRef, path, signal }) {
  let transport;
  const deadline = timed(signal, 20000);
  try {
    signal?.throwIfAborted();
    const chrome = findChrome();
    if (!chrome) return pending();
    transport = await liveTransport({ origin, origins, mounts, supabaseRef, path: canonicalAuditPath(path), signal: deadline,
      tlsDirectory: join(root, ".enter-live-tls-" + randomUUID()), probe: true });
    return await observeLivePage({ chrome, transport, signal: deadline, mounts });
  } catch {
    return pending();
  } finally {
    await transport?.close();
  }
}
