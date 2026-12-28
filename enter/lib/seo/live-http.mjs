// The live checker owns DNS and every TLS dial. A preflight hostname check
// followed by an ordinary fetch (or an environment proxy) would resolve twice.
import dns from "node:dns/promises";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { rootCertificates } from "node:tls";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";
import { canonicalLogicalOrigin } from "./audit-network.mjs";
import { canonicalAuditPath } from "./audit-path.mjs";

const reserved = new BlockList();
for (const cidr of [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16",
  "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16",
  "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/3",
  "2001::/23", "2001:db8::/32", "2002::/16", "3fff::/20",
]) {
  const [ip, prefix] = cidr.split("/");
  reserved.addSubnet(ip, Number(prefix), isIP(ip) === 4 ? "ipv4" : "ipv6");
}
const unicast6 = new BlockList();
unicast6.addSubnet("2000::", 3, "ipv6");
export function publicAddress(address) {
  if (typeof address !== "string" || address.includes("%")) return false;
  if (isIP(address) === 4) return !reserved.check(address, "ipv4");
  return isIP(address) === 6 && unicast6.check(address, "ipv6") && !reserved.check(address, "ipv6");
}

const denied = () => new Error("Live request outside the authorized public target");
const kinds = new Map([
  ["style", [/\.css$/i, /^text\/css$/i]],
  ["script", [/\.(?:[cm]?js)$/i, /^(?:application|text)\/(?:x-)?(?:javascript|ecmascript)$/i]],
  ["image", [/\.(?:avif|gif|ico|jpe?g|png|svg|webp)$/i, /^image\//i]],
  ["font", [/\.(?:woff2?|ttf|otf|eot)$/i, /^(?:font\/|application\/(?:font-|x-font-))/i]],
  ["video", [/\.(?:mp4|webm|ogv)$/i, /^video\//i]],
  ["audio", [/\.(?:mp3|wav|ogg|aac|m4a)$/i, /^audio\//i]],
]);

function hostAllowed(host) {
  return typeof host === "string" && host.length <= 253 && host.includes(".") && !isIP(host) &&
    !/\.(?:localhost|local|internal|lan|home|onion)$/.test(host) && host.split(".").every(label =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

const sensitive = /^(?:authorization|proxy-authorization|cookie|x-api-key|apikey|x-auth-token|x-access-token)$/i;
const publicHeaders = new Set(["accept", "content-type", "x-requested-with"]);
const restHeaders = new Set([...publicHeaders, "accept-profile", "apikey", "authorization", "x-client-info", "prefer", "range", "range-unit"]);
const names = s => (s || "").toLowerCase().split(",").map(h => h.trim()).filter(Boolean);

// This is a restriction on outbound traffic, not JWT authentication. The
// receiving project validates its own key. Never forward a browser session.
function anonymousKey(key, ref) {
  if (typeof key !== "string" || key.length > 1200) return false;
  if (/^sb_publishable_[\w-]{16,120}$/.test(key)) return true;
  if (!/^[\w-]+\.[\w-]+\.[\w-]{43}$/.test(key)) return false;
  try {
    const [head, payload] = key.split(".").map(part => Buffer.from(part, "base64url").toString());
    const claims = JSON.parse(payload);
    return JSON.parse(head).alg === "HS256" && claims.iss === "supabase" && claims.ref === ref &&
      claims.role === "anon" && Number.isSafeInteger(claims.exp) && claims.exp > Date.now() / 1000 &&
      Object.keys(claims).every(name => ["iss", "ref", "role", "iat", "exp"].includes(name));
  } catch { return false; }
}

function dataHeaders(method, incoming, ref) {
  if (method === "OPTIONS") {
    const verb = incoming["access-control-request-method"];
    const requested = names(incoming["access-control-request-headers"]);
    if (!["GET", "HEAD"].includes(verb) || requested.length > 12 ||
        requested.some(name => !(ref ? restHeaders : publicHeaders).has(name)) ||
        Object.keys(incoming).some(name => sensitive.test(name))) throw denied();
    return { "access-control-request-method": verb,
      ...(requested.length && { "access-control-request-headers": requested.join(",") }) };
  }
  if (Object.keys(incoming).some(k => sensitive.test(k) && !(ref && ["apikey", "authorization"].includes(k)))) throw denied();
  if (!ref) return {};
  const key = incoming.apikey;
  if (!anonymousKey(key, ref) || (incoming.authorization && incoming.authorization !== "Bearer " + key) ||
      (incoming["accept-profile"] && incoming["accept-profile"] !== "public")) throw denied();
  const fields = { apikey: key, "accept-profile": "public" };
  if (/^application\/(vnd\.pgrst\.object\+)?json$/i.test(incoming.accept)) fields.accept = incoming.accept;
  if (/^count=(exact|planned|estimated)$/.test(incoming.prefer)) fields.prefer = incoming.prefer;
  if (/^\d{1,8}-\d{1,8}$/.test(incoming.range)) fields.range = incoming.range;
  return fields;
}

// A page can name its static resources but cannot turn those references into
// a grant for another document or for another mount's data.
export function liveScope(origin, mounts, supabaseRef) {
  const site = new URL(canonicalLogicalOrigin(origin));
  if (site.port || !hostAllowed(site.hostname) || !Array.isArray(mounts) || mounts.length > 32) throw denied();
  const prefixes = mounts.map(path => {
    if (canonicalAuditPath(path) !== path || path.endsWith("/")) throw denied();
    return path;
  });
  const within = path => !prefixes.length || prefixes.some(base => path === base || path.startsWith(base + "/"));
  const restOrigin = /^[a-z0-9]{20}$/.test(supabaseRef) ? "https://" + supabaseRef + ".supabase.co" : null;
  function authorize(url, destination = "document", incoming = {}, method = "GET") {
    if (url.protocol !== "https:" || url.port || !hostAllowed(url.hostname) || url.username || url.password || url.hash ||
        url.href.length > 4096 || canonicalAuditPath(url.pathname) !== url.pathname) throw denied();
    const local = url.origin === origin && within(url.pathname);
    if (destination === "document") {
      if (!local || url.href !== origin + url.pathname) throw denied();
      return;
    }
    for (const [key, value] of url.searchParams) {
      // A nested PostgREST column list can exceed the normal filter budget.
      const columns = url.origin === restOrigin && key === "select" && /^[\w.,:!()*-]+$/.test(value);
      if (!/^[\w.:-]{1,80}$/.test(key) || /key|token|secret|password|signature|credential|session|auth(?!or(?:[_.:-]|$))/i.test(key) ||
          value.length > (columns ? 3072 : 512) || /[\p{C}]|eyJ[\w-]*\.eyJ|sb_(?:secret|publishable)_/u.test(value)) throw denied();
    }
    if (destination === "empty") {
      if (local && method !== "OPTIONS") return;
      if (url.origin === origin || incoming.origin !== origin || incoming["sec-fetch-mode"] !== "cors") throw denied();
      const rest = url.origin === restOrigin;
      if (rest && !/^\/rest\/v1\/(?!rpc$)[a-zA-Z_]\w{0,62}$/.test(url.pathname)) throw denied();
      return dataHeaders(method, incoming, rest ? supabaseRef : null);
    }
    if (!local && Object.keys(incoming).some(key => sensitive.test(key))) throw denied();
    const kind = kinds.get(destination);
    if (!kind || !local && !kind[0].test(url.pathname)) throw denied();
  }
  return { origin, authorize, tunnelHost: hostAllowed };
}

function resourceType(url, destination, headers, origin) {
  const mime = (headers["content-type"] || "").split(";")[0].trim();
  if (destination === "document") return;
  if (destination === "empty") {
    if (url.origin !== origin) {
      if (![origin, "*"].includes(headers["access-control-allow-origin"]) ||
          !/^application\/(?:[\w.+-]+\+)?json$/i.test(mime)) throw denied();
    } else if (/html/i.test(mime)) throw denied();
    return;
  }
  if (!kinds.get(destination)?.[1].test(mime)) throw denied();
}

const MAX_RESPONSE = 4 * 1024 * 1024;
const MAX_BYTES = 64 * 1024 * 1024;
function decode(buffer, encoding) {
  const options = { maxOutputLength: MAX_RESPONSE };
  switch (encoding) {
    case undefined: case "identity": return buffer;
    case "gzip": return gunzipSync(buffer, options);
    case "deflate": return inflateSync(buffer, options);
    case "br": return brotliDecompressSync(buffer, options);
    default: throw denied();
  }
}

async function publicDialAddress(hostname, signal) {
  signal.throwIfAborted();
  let stop;
  try {
    const cancelled = new Promise((_, reject) => {
      stop = () => reject(denied());
      signal.addEventListener("abort", stop, { once: true });
    });
    const records = await Promise.race([dns.lookup(hostname + ".", { all: true, verbatim: true }), cancelled]);
    if (!records.length || records.some(row => !publicAddress(row.address))) throw denied();
    return (records.find(row => row.family === 4) || records[0]).address;
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

// Cloudflare answers an anonymous visit from a datacenter network with a
// challenge that sets its own bot cookie. A browser sends that cookie on the
// next request and is served normally, so the reader keeps the same cookie per
// origin for this visit only. Cookies set by the site's session are never read
// or forwarded.
const botCookie = /^(?:__cf_bm|__cf_va__|cf_clearance)$/;

// Anonymous, single-hop transport. Callers decide separately
// whether a returned Location represents an authorized navigation.
export function liveReader(scope, signal, stats = { allowed: 0, blocked: 0, bytes: 0, tls_connections: 0 }) {
  const preflights = new Set();
  const cookies = new Map();
  const cookieHeader = origin => {
    const jar = cookies.get(origin);
    return jar?.size ? [...jar].map(([name, value]) => `${name}=${value}`).join("; ") : "";
  };
  const remember = (origin, headers) => {
    const lines = headers["set-cookie"];
    if (!lines) return false;
    let changed = false;
    for (const line of Array.isArray(lines) ? lines : [lines]) {
      const pair = String(line).split(";")[0];
      const index = pair.indexOf("=");
      const name = index > 0 ? pair.slice(0, index).trim() : "";
      if (!botCookie.test(name)) continue;
      const jar = cookies.get(origin) ?? new Map();
      jar.set(name, pair.slice(index + 1).trim());
      cookies.set(origin, jar);
      changed = true;
    }
    return changed;
  };
  async function read(url, method, destination, incoming = {}) {
    if (method === "OPTIONS") {
      preflights.delete("GET " + url.href);
      preflights.delete("HEAD " + url.href);
    }
    const extra = scope.authorize(url, destination, incoming, method);
    const preflight = method === "OPTIONS";
    if (!(["GET", "HEAD"].includes(method) || (preflight && destination === "empty" && extra)) ||
        (extra?.apikey && !preflights.has(method + " " + url.href)) ||
        stats.allowed >= 2048 || stats.bytes >= MAX_BYTES) throw denied();
    stats.allowed++;
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(10000)].filter(Boolean));
    const address = await publicDialAddress(url.hostname, deadline);
    deadline.throwIfAborted();
    const base = { host: url.hostname, "user-agent": "Enter-Site-Check/1.0", "accept-encoding": "gzip, deflate, br" };
    if (url.origin !== scope.origin) Object.assign(base, extra, { origin: scope.origin });
    const open = headers => new Promise((resolve, reject) => {
      const req = https.request({
        hostname: address, port: 443, servername: url.hostname, agent: false, rejectUnauthorized: true, ca: rootCertificates,
        method, path: url.pathname + url.search, headers, signal: deadline,
      }, resolve);
      req.on("error", reject);
      req.end();
    });
    const cookie = cookieHeader(url.origin);
    let response = await open(cookie ? { ...base, cookie } : base);
    // A challenge can survive the cookie replay, and that answer carries no new
    // cookie. Keep this visit's bot cookie and try again after a short pause.
    for (let attempt = 0; attempt < 3 && /^challenge$/i.test(response.headers["cf-mitigated"] || ""); attempt++) {
      remember(url.origin, response.headers);
      const next = cookieHeader(url.origin);
      if (!next) break;
      response.destroy();
      if (attempt) {
        try { await delay(300 * attempt, undefined, { signal: deadline }); } catch { break; }
      }
      response = await open({ ...base, cookie: next });
    }
    remember(url.origin, response.headers);
    if (preflight) {
      response.destroy();
      const h = response.headers, verb = extra["access-control-request-method"];
      const methods = names(h["access-control-allow-methods"]), allowed = names(h["access-control-allow-headers"]);
      const requested = names(extra["access-control-request-headers"]);
      if (response.statusCode < 200 || response.statusCode >= 300 ||
          ![scope.origin, "*"].includes(h["access-control-allow-origin"]) ||
          (methods.length && !methods.includes("*") && !methods.includes(verb.toLowerCase())) ||
          requested.some(k => !allowed.includes(k) && (k === "authorization" || !allowed.includes("*")))) throw denied();
      if (requested.includes("apikey")) {
        for (const allowedVerb of ["GET", "HEAD"]) {
          if (allowedVerb === verb || methods.includes("*") || methods.includes(allowedVerb.toLowerCase())) {
            preflights.add(allowedVerb + " " + url.href);
          }
        }
      }
      return { status: response.statusCode, headers: h, body: Buffer.alloc(0) };
    }
    if (destination === "document" && /^challenge$/i.test(response.headers["cf-mitigated"] || "")) {
      response.destroy();
      return { status: response.statusCode, headers: response.headers, body: Buffer.alloc(0) };
    }
    try {
      if (extra?.apikey && response.statusCode >= 300 && response.statusCode < 400) throw denied();
      if (method === "HEAD" && destination === "empty" && url.origin !== scope.origin) {
        if (![scope.origin, "*"].includes(response.headers["access-control-allow-origin"])) throw denied();
      } else resourceType(url, destination, response.headers, scope.origin);
    }
    catch (error) { response.destroy(); throw error; }
    const chunks = [];
    let size = 0;
    for await (const chunk of response) {
      stats.bytes += chunk.length;
      size += chunk.length;
      if (size > MAX_RESPONSE || stats.bytes > MAX_BYTES) throw denied();
      chunks.push(chunk);
    }
    const body = size ? decode(Buffer.concat(chunks), response.headers["content-encoding"]) : Buffer.alloc(0);
    stats.bytes += Math.max(0, body.length - size);
    if (stats.bytes > MAX_BYTES) throw denied();
    return { status: response.statusCode, headers: response.headers, body };
  }
  return { stats, read };
}
