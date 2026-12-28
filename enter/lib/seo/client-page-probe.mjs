import { setTimeout as delay } from "node:timers/promises";
import { Cdp, launchChrome } from "../cdp.mjs";
import { sameDisplayURL } from "./audit-path.mjs";
import { PAINT_WINDOW_MS, readFirstScreen } from "./first-screen.mjs";

// Runs in an isolated browser world. Return the verdict alone: no page text,
// form values, links, or redirect destinations are copied into the report.
export function inspectContent(originalHTML, live = false) {
  const root = document.querySelector('main, [role="main"]') || document.body;
  if (!root) return "unconfirmed";
  const visible = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    !el.closest('[hidden], [aria-hidden="true"], [inert]');
  const ignore = 'header, footer, nav, aside, script, style, template, noscript, [role="navigation"], [role="progressbar"], [aria-busy="true"], [class*="skeleton" i], .animate-pulse, .spinner, .sr-only' +
    (live ? ', [role="banner"], [role="contentinfo"], [role="menu"], [role="toolbar"], [role="complementary"], [role="dialog"]' : "");
  const skip = ignore + ', a, button, [role="button"], :disabled, [aria-disabled="true"]';
  // Bound the work even when the page has a large feed.
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const title = [], body = [];
  let prose = false;
  for (let i = 0, size = 0, node; i < 3000 && size < 6000 && (node = walk.nextNode()); i++) {
    const el = node.parentElement;
    const text = node.data.slice(0, 6000).trim();
    if (!text || el.closest(skip) || !visible(el)) continue;
    size += text.length;
    if (el.closest('h1,h2,h3,[role="heading"]')) title.push(text);
    else {
      if (el.closest("article,p,blockquote,[itemprop=articleBody]")) prose = true;
      body.push(text);
    }
  }
  const squash = parts => parts.join(" ").replace(/\s+/g, " ").trim();
  const heading = squash(title), copy = squash(body);
  // An HTTP 200 guide may itself discuss error screens. Never infer
  // document failure or a challenge from the visitor's language.
  if (live && (root.closest(ignore) || !visible(root))) return "unconfirmed";

  // Compare against the actual first response, not a second fetch. Parsing in
  // an inert template avoids running scripts or requesting resources again.
  // Changes to the shell's title, navigation or a clock cannot supply prose.
  let evidence = copy;
  if (originalHTML !== null) {
    const template = document.createElement("template");
    template.innerHTML = originalHTML;
    for (const node of template.content.querySelectorAll("script, style, noscript, template")) node.remove();
    const normalize = text => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    const initial = normalize(template.content.textContent);
    evidence = body.filter(text => !initial.includes(normalize(text))).join("");
  }
  const weight = text => text.replace(/[^\p{L}\p{N}]/gu, "").replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, "xx").length;
  const length = weight(evidence);
  if ((length >= 24 && (heading || prose)) || (length >= 100 && root !== document.body)) return "readable";
  // A local fallback still needs substantive new text after hydration.
  if (!live) return "unconfirmed";

  // Short messages and forms are legitimate anonymous views. A title
  // alongside an unfinished feed is insufficient evidence on its own.
  const titled = weight(heading) >= 4;
  // A short, unstructured shell with scripts can be the initial view of
  // a delayed app. Wait for hydration without interpreting its words.
  if (length && !heading && !prose && length < 24 && document.scripts.length &&
      !root.querySelector("input, textarea, select, button, [role=button]")) return "settling";
  if (length || (heading && !root.querySelector("a, img, [aria-busy=true], [role=progressbar], [class*=skeleton i], .animate-pulse, .spinner, fieldset:disabled"))) return "readable";

  // Look for complementary visible signals without clicking, reading input
  // values, or returning names and URLs to the caller.
  function label(el) {
    const ids = (el.getAttribute("aria-labelledby") || "").split(/\s+/).slice(0, 5);
    return (el.getAttribute("aria-label") || ids.map(id => document.getElementById(id)?.innerText).join(" ").trim() ||
      el.getAttribute("alt") || el.labels?.[0]?.innerText || el.innerText || "").trim().slice(0, 300);
  }
  const destinations = new Set(), names = new Set(), images = new Set();
  let cards = 0;
  // A view can be entirely graphical or rendered inside an open web component.
  // Inspect layout and browser paint signals only. Never read pixels or form data.
  const painted = performance.getEntriesByName("first-contentful-paint", "paint").length > 0;
  const pending = root.querySelector('[aria-busy=true], [role=progressbar], [class*=skeleton i], .animate-pulse, .spinner');
  const trees = [document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT)];
  let remaining = 3000, backgrounds = 64;
  while (trees.length && remaining-- > 0) {
    const el = trees.at(-1).nextNode();
    if (!el) { trees.pop(); continue; }
    if (el.closest(ignore) || el.closest(':disabled, [aria-disabled="true"]')) continue;
    const control = el.matches("a[href], img, input, textarea, select, button, [role=button]");
    if (!control && !el.shadowRoot && trees.length === 1 && !el.matches("canvas,svg,video") && !backgrounds) continue;
    if (el.shadowRoot && !el.closest('[hidden],[inert],[aria-hidden="true"]')) {
      trees.push(document.createTreeWalker(el.shadowRoot, NodeFilter.SHOW_ELEMENT));
    }
    if (!visible(el)) continue;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (trees.length > 1 && el.getRootNode() instanceof ShadowRoot && el.matches("h1,h2,h3,p,article,[role=heading]") && el.innerText?.trim()) return "readable";
    if (box.width >= 180 && box.height >= 120 && !el.closest('[role="presentation"]')) {
      if (el.matches("canvas") && painted && el.width && el.height) return "readable";
      if (el.matches("video") && el.readyState >= 2 && el.videoWidth) return "readable";
      if (el.matches("img") && el.complete && el.naturalWidth >= 48 && el.naturalHeight >= 48 &&
          (label(el) || (!heading && !pending))) return "readable";
      if (el.matches("svg") && el.getBBox().width && el.getBBox().height) return "readable";
      if (painted && backgrounds && !heading && !pending && el.matches("div,section,figure")) {
        backgrounds--;
        const background = getComputedStyle(el).backgroundImage;
        if (background.startsWith('url("') && background.endsWith('")') &&
            performance.getEntriesByName(background.slice(5, -2), "resource").some(r => r.decodedBodySize > 0 && r.responseStatus === 200)) return "readable";
      }
    }
    if (!control) continue;
    // Score the anonymous view itself, including short forms in any language.
    if (el.matches("input, textarea, select, button, [role=button]")) return "readable";
    const name = label(el);
    if (!name) continue;
    const size = weight(name);
    if (el.matches("a[href]")) {
      if (el.origin !== location.origin || el.pathname === location.pathname || !el.pathname || size < 6 ||
          destinations.has(el.pathname) || names.has(name)) continue;
      if (!heading && !pending && root !== document.body) return "readable";
      const card = el.closest('article, [role="article"]') || el.querySelector('h2,h3,p,[role="heading"]');
      const listItem = el.closest('li, [role="listitem"]');
      if (!card && !(titled && root !== document.body && (listItem || size >= 12))) continue;
      destinations.add(el.pathname);
      names.add(name);
      if (card) cards++;
    } else if (el.matches("img")) {
      if (!el.complete || el.naturalWidth < 48 || el.naturalHeight < 48 || box.width < 80 || box.height < 56 ||
          size < 6 || el.closest('[role="presentation"]')) continue;
      const caption = el.closest("figure")?.querySelector("figcaption");
      if (titled || (caption && visible(caption) && caption.innerText.trim()) ||
          (root !== document.body && size >= 18 && box.width >= 180 && box.height >= 120)) return "readable";
      images.add(name);
    }
  }
  if ((destinations.size >= 2 && (titled || cards >= 2)) || images.size >= 2) return "readable";
  return "unconfirmed";
}

// Client-only routes can render through 404.html. Keep the status of the
// requested document, even across HTTP redirects, history changes and iframes.
export async function probeClientPage({ chrome, transport, url, signal }) {
  let browser, cdp, stop, unsubscribe, status, mime, requestId, redirect;
  const timeout = AbortSignal.timeout(6000);
  const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
  async function navigate() {
    cdp = await Cdp.connect(browser.endpoint);
    if (deadline.aborted) { cdp.close(); return "unconfirmed"; }
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (name, args) => cdp.send(name, args, sessionId);
    await send("Page.enable");
    await send("Network.enable", { maxResourceBufferSize: 1024 * 1024, maxTotalBufferSize: 8 * 1024 * 1024 });
    const { frameTree } = await send("Page.getFrameTree");
    const frameId = frameTree.frame.id;
    const ready = new Promise(resolve => {
      unsubscribe = cdp.on(({ method, params, sessionId: id }) => {
        if (id !== sessionId) return;
        if (method === "Page.domContentEventFired") resolve();
        if (params.frameId !== frameId || params.type !== "Document") return;
        if (method === "Network.requestWillBeSent") {
          status ??= params.redirectResponse?.status;
          if (params.request.url !== url) redirect ||= params.request.url;
        }
        if (method === "Network.responseReceived" && params.response.url === url) {
          status ??= params.response.status;
          mime = params.response.mimeType;
          requestId = params.requestId;
          if (status === 401 || status === 403) resolve();
        }
      });
    });
    const navigation = await send("Page.navigate", { url });
    if (navigation.errorText && status !== 401 && status !== 403) return redirect ? "redirect" : "unconfirmed";
    await ready;
    if (status === 401 || status === 403) return "denied";
    if (redirect) return "redirect";
    if (![200, 404].includes(status) || !/^(?:text\/html|application\/xhtml\+xml)$/i.test(mime)) return "unconfirmed";
    let originalHTML = null;
    if (status === 404) {
      const response = await send("Network.getResponseBody", { requestId });
      if (!response.body || response.base64Encoded) return "unconfirmed";
      originalHTML = response.body;
    }
    // Give hydration and lazy chunks a chance to replace the initial shell.
    for (const ms of [900, 500, 500]) {
      await delay(ms, undefined, { signal: deadline });
      const { frameTree: current } = await send("Page.getFrameTree");
      const destination = current.frame.url + (current.frame.urlFragment || "");
      if (redirect || destination !== url) return "redirect";
      const { executionContextId } = await send("Page.createIsolatedWorld", { frameId, worldName: "enter-route-access" });
      const { result } = await send("Runtime.callFunctionOn", {
        functionDeclaration: inspectContent.toString(), executionContextId, arguments: [{ value: originalHTML }], returnByValue: true,
      });
      if (result?.value === "readable") return result.value;
    }
    return "unconfirmed";
  }

  let reason = "unconfirmed";
  try {
    deadline.throwIfAborted();
    browser = await launchChrome(chrome, { proxyOrigin: transport.origin, spki: transport.spki });
    deadline.throwIfAborted();
    const expired = new Promise(resolve => {
      stop = () => resolve("unconfirmed");
      deadline.addEventListener("abort", stop, { once: true });
    });
    reason = await Promise.race([navigate(), expired]);
  } catch {
    // A failed or interrupted observation provides no access evidence.
  } finally {
    if (stop) deadline.removeEventListener("abort", stop);
    unsubscribe?.();
    cdp?.close();
    await browser?.close();
  }
  return status ? { reason, http_status: status } : { reason };
}

// One fresh browser profile per probe. Only the main frame determines page
// identity. A failed third-party image or an iframe is not a failed page.
export async function probePage({ chrome, transport, url, signal, checkScripts, onPaint }) {
  const browser = await launchChrome(chrome, { proxyOrigin: transport.origin, spki: transport.spki, defaultGraphics: !!onPaint });
  let cdp, timer, abort;
  let redirect, status, mime;
  const requests = [];
  async function navigate() {
    cdp = await Cdp.connect(browser.endpoint);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (name, args) => cdp.send(name, args, sessionId);
    await send("Page.enable");
    await send("Network.enable");
    const { frameTree } = await send("Page.getFrameTree");
    const main = frameTree.frame.id;
    const loaded = new Promise(resolve => cdp.on(({ method, params, sessionId: id }) => {
      if (id !== sessionId) return;
      if (method === "Page.loadEventFired") resolve();
      if (params.frameId !== main) return;
      if (method === "Network.requestWillBeSent" && params.type === "Document" && params.request.url !== url) redirect = params.request.url;
      if (method !== "Network.responseReceived") return;
      const response = params.response;
      if (params.type === "Document") { status = response.status; mime = response.mimeType; }
      if (params.type === "Script" && requests.length < 2048) requests.push({ url: response.url, statusCode: response.status, mimeType: response.mimeType });
    }));
    const began = performance.now();
    const navigation = await send("Page.navigate", { url });
    if (navigation.errorText && !redirect) return "AUDIT_DOCUMENT_UNAVAILABLE";
    await loaded;
    const remaining = onPaint && status === 200 && !redirect ? PAINT_WINDOW_MS - (performance.now() - began) : 0;
    await delay(Math.max(1000, remaining), undefined, { signal });
    const { frameTree: final } = await send("Page.getFrameTree");
    const displayed = final.frame.url + (final.frame.urlFragment || "");
    if (!sameDisplayURL(url, displayed)) redirect ||= displayed;
    if (redirect) return "AUDIT_ROUTE_REDIRECTED";
    if (status === 401 || status === 403) return "AUDIT_ACCESS_RESTRICTED";
    if (!(status >= 200 && status < 300) || !/^(?:text\/html|application\/xhtml\+xml)$/i.test(mime)) return "AUDIT_DOCUMENT_UNAVAILABLE";
    checkScripts?.(requests);
    const { executionContextId } = await send("Page.createIsolatedWorld", { frameId: final.frame.id, worldName: "enter-page-access" });
    const { result } = await send("Runtime.evaluate", {
      expression: "Boolean(document.body && (document.body.innerText.trim() || document.body.querySelector('iframe,input') || (" +
        inspectContent.toString() + ")(null,true) === 'readable'))", contextId: executionContextId, returnByValue: true,
    });
    if (result?.value !== true) return "AUDIT_DOCUMENT_UNAVAILABLE";
    if (onPaint && status === 200) onPaint(await readFirstScreen(send, final.frame, navigation.loaderId));
    return null;
  }
  try {
    signal?.throwIfAborted();
    const deadline = new Promise(resolve => {
      abort = () => resolve("AUDIT_ACCESS_UNCONFIRMED");
      timer = setTimeout(abort, 12000);
      signal?.addEventListener("abort", abort, { once: true });
    });
    return await Promise.race([navigate(), deadline]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
    cdp?.close();
    await browser.close();
  }
}
