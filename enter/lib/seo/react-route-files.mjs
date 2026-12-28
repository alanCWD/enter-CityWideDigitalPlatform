import { opendirSync } from "node:fs";
import { createRequire } from "node:module";
import { containedPath, regularBytes } from "../runtime-files.mjs";
import { parseStrictJson } from "../strict-json.mjs";

const require = createRequire(import.meta.url);
function normalizeAppPath(value) {
  try { return require("next/dist/shared/lib/router/utils/app-paths.js").normalizeAppPath(value); }
  catch { return undefined; }
}

// Read framework output as data only. In particular, do not import a route
// config, run a project's CLI or evaluate an assignment in a client bundle.
function manifests(root, limit) {
  let remaining = 4 * 1024 * 1024;
  function read(name, assignment = false) {
    try {
      const data = regularBytes(containedPath(root, name, { source: true }), Math.min(remaining, 1024 * 1024));
      remaining -= data.length;
      if (!assignment) return parseStrictJson(data, name);
      const match = /^\s*window\.__(?:reactRouter|remix)Manifest\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(data.toString("utf8"));
      if (match) return parseStrictJson(match[1], name);
    } catch (err) { if (err.code !== "ENOENT") limit(); }
  }
  function bundle(dir) {
    let handle, latest = "", count = 0;
    try {
      handle = opendirSync(containedPath(root, dir, { source: true }));
      for (let entry; (entry = handle.readSync());) {
        if (++count > 5000) { limit(); break; }
        if (entry.isFile() && /^manifest-[\w-]+\.js$/.test(entry.name)) {
          if (latest) return limit(); // Stale mixed builds are ambiguous.
          latest = entry.name;
        }
      }
    } catch (err) { if (err.code !== "ENOENT") limit(); }
    finally { handle?.closeSync(); }
    if (latest) return read(dir + "/" + latest, true)?.routes;
  }
  return { read, bundle };
}

// react-router routes --json is nested. The browser manifest uses parentId.
// Pathless layouts contribute their children, and index routes own the parent.
function reactRouter(routes, add, limit) {
  if (!routes || typeof routes !== "object") return;
  const nested = Array.isArray(routes);
  const children = new Map();
  if (!nested) {
    for (const [id, row] of Object.entries(routes)) {
      if (typeof row?.id !== "string" || row.id !== id) continue;
      if (!children.has(row.parentId)) children.set(row.parentId, []);
      children.get(row.parentId).push(row);
    }
  }
  let budget = 2048;
  function walk(rows, prefix, depth) {
    if (!Array.isArray(rows)) return;
    if (depth > 64) return limit();
    for (const row of rows) {
      if (--budget < 0) return limit();
      if (!row || (nested && typeof row.file !== "string") || (row.path != null && typeof row.path !== "string")) continue;
      const path = row.path ?? "";
      const value = path.startsWith("/") ? path : (prefix + "/" + path).replace(/\/+$/, "") || "/";
      if (value.length > 2048) { limit(); continue; }
      if ((path || row.index === true) && !/^\/api(?:\/|$)/.test(value)) add(value);
      walk(nested ? row.children : children.get(row.id), value === "/" ? "" : value, depth + 1);
    }
  }
  walk(nested ? routes : children.get(undefined), "", 0);
}

function nextPath(value, app, fromFile = false) {
  if (typeof value !== "string" || !value.startsWith("/")) return;
  const parts = value.split("/").filter(Boolean);
  if (app) {
    if (parts.at(-1) !== "page" || parts.some(p => /^(?:_|\(\.)/.test(p))) return;
  } else {
    if (fromFile && parts.at(-1) === "index") parts.pop();
    if (["404", "500", "_app", "_document", "_error", "_not-found", "_global-error"].includes(parts[0])) return;
  }
  const result = app ? normalizeAppPath(value) : "/" + parts.join("/");
  if (!/^\/(?:api|_next)(?:\/|$)/.test(result)) return result;
}

function tanstack(program, add, analyze) {
  const factories = new Set();
  for (const item of program?.body ?? []) {
    if (item.type === "ImportDeclaration" && item.source.value === "@tanstack/react-router") {
      for (const spec of item.specifiers) {
        if (["createFileRoute", "createLazyFileRoute"].includes(spec.imported?.name)) factories.add(spec.local.name);
      }
    }
  }
  function emit(path, analysis) {
    if (typeof path !== "string" || !path.startsWith("/")) return;
    const parts = path.split("/").filter(p => p && !/^\(.+\)$/.test(p) && !p.startsWith("_"));
    if (!parts.length && path !== "/") return;
    const value = "/" + parts.map(p => p === "$" ? "*" : p.replace(/_$/, "").replace(/^\$([\w-]+)$/, ":$1")).join("/");
    if (!/^\/(?:api|_next)(?:\/|$)/.test(value)) add(value, analysis);
  }
  for (const item of program?.body ?? []) {
    const node = item.type === "ExportNamedDeclaration" ? item.declaration : item;
    if (node?.type === "TSInterfaceDeclaration" && node.id.name === "FileRoutesByFullPath") {
      for (const field of node.body.body) emit(field.key?.value);
    }
    if (node?.type !== "VariableDeclaration") continue;
    for (const binding of node.declarations) {
      const call = binding.init?.callee;
      if (call?.type === "CallExpression" && factories.has(call.callee.name)) {
        emit(call.arguments[0]?.value, () => analyze(binding.init.arguments[0]?.properties));
      }
    }
  }
}

// The callback shares the declaration scanner's bounded file index and ASTs.
// Only Next projects assign URL meaning to ordinary files inside pages/.
export function frameworkRoutes(root, addPage, addClient, limit) {
  const { read, bundle } = manifests(root, limit);
  const pkg = read("package.json");
  const apps = read(".next/server/app-paths-manifest.json");
  const pages = read(".next/server/pages-manifest.json");
  const appRoutes = read(".next/app-path-routes-manifest.json");
  const routes = read(".next/routes-manifest.json");
  const next = apps || pages || appRoutes || routes || pkg?.dependencies?.next || pkg?.devDependencies?.next;
  const handlers = new Set();
  for (const map of [apps, appRoutes, pages]) {
    if (!map || typeof map !== "object" || Array.isArray(map)) continue;
    for (const [key, file] of Object.entries(map)) {
      if (map !== pages && key.endsWith("/route")) handlers.add(normalizeAppPath(key));
      const route = nextPath(key, map !== pages);
      if (route && typeof file === "string") addPage(route);
    }
  }
  for (const list of [routes?.staticRoutes, routes?.dynamicRoutes]) {
    if (!Array.isArray(list)) continue;
    for (const row of list) {
      const route = nextPath(row?.page, false);
      if (route && !handlers.has(route)) addPage(route);
    }
  }
  for (const manifest of [bundle("build/client/assets"), bundle("public/build"), read("react-router.routes.json"), read("routes.json")]) {
    reactRouter(manifest, addClient, limit);
  }
  return (name, readSource, analyze, getProgram) => {
    const file = /^(?:src\/)?(app|pages)\/(.+)\.(?:[jt]sx?|mdx)$/.exec(name);
    if (file && (next || file[1] === "app")) {
      const route = nextPath("/" + file[2], file[1] === "app", true);
      if (route) addPage(route, analyze);
    }
    if (/\.[cm]?[jt]sx?$/.test(name) && /\bFileRoutesByFullPath\b|@tanstack\/react-router/.test(readSource() ?? "")) {
      tanstack(getProgram(), addClient, analyze);
    }
  };
}
