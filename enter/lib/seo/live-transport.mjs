import http from "node:http";
import https from "node:https";
import { parseHTML } from "linkedom";
import { sameRoutePath } from "./audit-path.mjs";
import { ephemeralTls } from "./audit-network.mjs";
import { liveReader, liveScope } from "./live-http.mjs";

const passHeaders = ["content-type", "cache-control", "vary", "access-control-max-age", "content-language", "last-modified", "x-robots-tag",
  "access-control-allow-origin", "access-control-allow-methods", "access-control-allow-headers", "access-control-expose-headers", "content-range", "cross-origin-resource-policy", "timing-allow-origin", "content-security-policy",
  "referrer-policy", "strict-transport-security", "cross-origin-opener-policy", "permissions-policy",
  "x-content-type-options", "x-frame-options", "x-xss-protection"];
const redirects = new Set([301, 302, 303, 307, 308]);

// Executed both on the server HTML and in the isolated rendered document.
// Avoid relying on a 403 or on a single generic "please wait" phrase.
export function documentSignals(document) {
  const challenge = !!document.querySelector("#challenge-running, #challenge-stage, form#challenge-form") &&
    !!document.querySelector('[src*="/cdn-cgi/challenge-platform/"], [action*="__cf_chl"]');
  const robots = [...document.querySelectorAll("meta[name]")].some(meta =>
    /^(?:robots|googlebot|bingbot)$/i.test(meta.getAttribute("name").trim()) &&
    /(?:^|[\s,])(?:noindex|none)(?:[\s,]|$)/i.test(meta.getAttribute("content") || ""));
  return { challenge, robots };
}

// Match the local audit's bootstrap check. Chunks requested later for other
// routes or optional widgets must not invalidate the current document.
function collectStartupScripts(document, url, scripts) {
  let base = url;
  try { base = new URL(document.querySelector("base[href]")?.getAttribute("href") || "", url); }
  catch { /* An invalid base falls back to the document URL. */ }
  for (const element of document.querySelectorAll("script[src]:not([nomodule])")) {
    let script;
    try { script = new URL(element.getAttribute("src"), base); } catch { continue; }
    if (script.origin !== url.origin || !script.pathname.includes("/_next/static/")) continue;
    script.hash = "";
    scripts.add(script.href);
    if (scripts.size > 2048) throw new Error("Startup scripts exceed the request budget");
  }
}

function observeDocument({ status, headers, body }, url, scripts) {
  if (/^challenge$/i.test(headers["cf-mitigated"] || "")) return { status, challenge: true };
  const html = /^(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(headers["content-type"] || "");
  const text = html ? body.toString("utf8") : "";
  const document = html ? parseHTML(text).document : null;
  const flags = document ? documentSignals(document) : {};
  const challenge = flags.challenge ||
    /(?:window\.)?_cf_chl_opt\s*=/.test(text) && /\/cdn-cgi\/challenge-platform\//i.test(text);
  const noindex = flags.robots || /(?:^|[:\s,])(?:noindex|none)(?:[\s,]|$)/i.test(headers["x-robots-tag"] || "");
  if (document && !challenge && !redirects.has(status)) collectStartupScripts(document, url, scripts);
  return { status, html, challenge, noindex, empty: html && !text.trim() };
}

// A single main-frame target and a fresh proxy per observation. Only a probe
// can follow a canonical URL for the same route. Scoring stays on its exact final URL.
export async function liveTransport({ origin, mounts, origins = [], path, signal, tlsDirectory, probe = false, supabaseRef, expectedNoindex = false,
  stats = { allowed: 0, blocked: 0, bytes: 0, tls_connections: 0 } }) {
  const scopes = new Map([[origin, liveScope(origin, mounts, supabaseRef)]]);
  if (probe && !mounts.length && Array.isArray(origins) && origins.length <= 32) {
    for (const other of origins) scopes.set(other, liveScope(other, [], supabaseRef));
  }
  const initial = new URL(origin + path);
  if (initial.href !== origin + path) throw new Error("Invalid live target");
  scopes.get(origin).authorize(initial);
  const evidence = { url: initial, hops: 0, reads: 0 };
  const controller = new AbortController();
  const deadline = AbortSignal.any([signal, controller.signal].filter(Boolean));
  const readers = new Map([...scopes].map(([name, scope]) => [name, liveReader(scope, deadline, stats)]));
  const tls = ephemeralTls(origin, tlsDirectory);
  const sockets = new Set(), tunnels = new Map(), initiators = new Set();
  const startupScripts = new Set();
  function pageRequest(headers) {
    return headers.origin === evidence.url.origin || headers.referer === evidence.url.href ||
      headers.referer === evidence.url.origin + "/" || initiators.has(headers.referer) ||
      (headers.host === evidence.url.hostname && headers["sec-fetch-site"] === "same-origin");
  }
  const deny = response => {
    // Chromium can make unrelated background requests even in a fresh
    // profile. A blocked background request says nothing about this page.
    const incoming = response.req.headers;
    if (incoming["sec-fetch-dest"] === "empty" && pageRequest(incoming)) evidence.dataBlocked = true;
    stats.blocked++;
    response.writeHead(403, { "Content-Type": "text/plain" }).end();
  };
  function move(url) {
    const moved = follow(url);
    if (!moved) evidence.blockedRedirect = true;
    return moved;
  }
  function follow(url) {
    if (evidence.blockedRedirect) return false;
    if (url.href === evidence.url.href) return true;
    evidence.redirect = true;
    const scope = scopes.get(url.origin);
    if (!scope || url.username || url.password) return false;
    const plain = new URL(url.origin + url.pathname);
    try { scope.authorize(plain); } catch { return false; }
    // Keep only the scoped destination for diagnostics. Never request an
    // unrelated landing page or let its status replace the requested one.
    if (!sameRoutePath(initial.pathname, plain.pathname)) {
      if (probe) evidence.destination = plain;
      return false;
    }
    if (!probe || evidence.hops >= 3 || url.href !== plain.href) return false;
    evidence.url = plain;
    evidence.hops++;
    return true;
  }
  async function forward(request, response, host) {
    let main = false, startup = false;
    try {
      const preflight = request.method === "OPTIONS";
      if (deadline.aborted || (!preflight && !["GET", "HEAD"].includes(request.method)) ||
          request.headers["transfer-encoding"] || Number(request.headers["content-length"] || 0)) return deny(response);
      const raw = host ? "https://" + host + request.url : request.url;
      const url = new URL(raw);
      if (raw !== url.href || host && (!request.url.startsWith("/") || request.headers.host !== host || url.hostname !== host)) return deny(response);
      // Direct HTTP requests to this listener come from SEOmator's fetch shim.
      // Its link checks may not authorize a new document or another host.
      let destination = host ? request.headers["sec-fetch-dest"] : "document";
      if (!host && url.href !== evidence.url.href) {
        if (url.origin !== evidence.url.origin || !["/robots.txt", "/sitemap.xml"].includes(url.pathname)) return deny(response);
        destination = "empty";
      }
      if (!destination) return deny(response);
      if (preflight && (!host || destination !== "empty" || url.origin === evidence.url.origin ||
          request.headers.origin !== evidence.url.origin || request.headers["sec-fetch-mode"] !== "cors" ||
          !["GET", "HEAD"].includes(request.headers["access-control-request-method"]))) return deny(response);
      // A scoring engine may check links or send HEAD requests to the exact
      // target. Only the target GET can change the document evidence. Actual
      // redirects are checked below, and by the browser's final URL.
      main = destination === "document" && request.method === "GET";
      if (destination === "document" && url.href !== evidence.url.href &&
          (!main || !probe || !move(url))) return deny(response);
      startup = destination === "script" && request.method === "GET" && startupScripts.has(url.href);
      if (!main && !evidence.document) return deny(response);
      if (!main && host && !pageRequest(request.headers)) {
        if (startup) evidence.startupError = true;
        return deny(response);
      }
      const reader = readers.get(evidence.url.origin);
      const result = await reader.read(url, request.method, destination, host ? request.headers : {});
      const { status, headers, body } = result;
      if (["script", "style"].includes(destination) && status === 200) initiators.add(url.href);
      if (main) {
        const doc = observeDocument(result, url, startupScripts);
        evidence.firstStatus ??= status;
        evidence.document = doc;
        evidence.reads++;
        if (doc.challenge) evidence.challenge = status;
        if (status !== 200 || !doc.html || doc.empty || doc.noindex !== expectedNoindex) evidence.invalid = true;
      }
      if (startup && (status < 200 || status >= 300 || !body.length || !/javascript|ecmascript/i.test(headers["content-type"] || ""))) evidence.startupError = true;
      const output = {};
      for (const name of passHeaders) if (headers[name]) output[name] = headers[name];
      if (preflight) {
        if (status < 200 || status >= 300) return deny(response);
        return response.writeHead(status, output).end();
      }
      if (redirects.has(status)) {
        if (!main || !headers.location || headers.location.length > 2048) return deny(response);
        const next = new URL(headers.location, url);
        if (next.href === url.href || !move(next)) { evidence.redirect = true; return deny(response); }
        output.location = next.href;
      }
      response.writeHead(status, output).end(body);
    } catch {
      if (main) evidence.unavailable = true;
      if (startup) evidence.startupError = true;
      if (!response.headersSent) deny(response);
      else response.destroy();
    }
  }

  const server = http.createServer((req, res) => forward(req, res));
  server.on("connection", socket => {
    sockets.add(socket);
    socket.on("error", () => socket.destroy());
    socket.once("close", () => sockets.delete(socket));
  });
  server.on("connect", (req, socket, head) => {
    const host = req.url.endsWith(":443") ? req.url.slice(0, -4) : "";
    if (!scopes.get(evidence.url.origin).tunnelHost(host) || tunnels.size >= 64 && !tunnels.has(host) || stats.tls_connections >= 2048) {
      stats.blocked++;
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    let secure = tunnels.get(host);
    if (!secure) {
      secure = https.createServer({ key: tls.key, cert: tls.cert, minVersion: "TLSv1.2" }, (req, res) => forward(req, res, host));
      secure.on("tlsClientError", (_error, client) => client.destroy());
      tunnels.set(host, secure);
    }
    stats.tls_connections++;
    socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    if (head.length) socket.unshift(head);
    secure.emit("connection", socket);
  });
  try { await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); }); }
  catch (error) { tls.cleanup(); throw error; }
  let closing;
  return {
    origin: "http://127.0.0.1:" + server.address().port, spki: tls.spki, stats, evidence, move,
    close() {
      closing ||= (async () => {
        controller.abort();
        for (const socket of sockets) socket.destroy();
        await new Promise(resolve => server.close(resolve));
        tls.cleanup();
      })();
      return closing;
    },
  };
}
