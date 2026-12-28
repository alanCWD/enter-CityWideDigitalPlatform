import { opendirSync } from "node:fs";
import path from "node:path";
import { containedPath, memberName, regularBytes } from "../runtime-files.mjs";
import { clientDeclaration } from "./client-routes.mjs";
import { parseProgram } from "./route-components.mjs";
import { sourceAnalyzer } from "./route-source.mjs";

const script = /\.[cm]?[jt]sx?$/i;
const extensions = [".tsx", ".jsx", ".ts", ".js", ".mts", ".mjs", ".cts", ".cjs"];
const ignoredDir = /^(?:node_modules|bower_components|__tests__|__fixtures__|__mocks__|__snapshots__)$/i;
const generated = /^(?:vendor|dist|build|out|coverage|storybook-static|reports)$/i;
const ignoredFile = /\.(?:spec|test|stories|story|min|d)\.[cm]?[jt]sx?$/i;
const wrappers = new Set(["JSXExpressionContainer", "TSAsExpression", "TSSatisfiesExpression", "TSTypeAssertion", "TSNonNullExpression", "ParenthesizedExpression"]);
const key = item => !item.computed && (item.key?.name ?? item.key?.value ?? item.name?.name);
const prop = (fields, name) => fields.find(field => key(field) === name)?.value;
const property = node => node.computed ? node.property?.value : node.property?.name;
const devRoutes = "@react-router/dev/routes";
const reactRouter = new Set(["react-router", "react-router-dom", "react-router-dom-v5-compat"]);

// Enumerate once. Neither a source reference nor a file convention can read
// anything outside this index. Failed reads and failed parses are cached too.
function sources(root, limit) {
  const files = new Map();
  let bytes = 8 * 1024 * 1024, entries = 5000;
  // Compact generated expressions can have many more AST nodes per byte
  // than application code. Bound the retained trees as well as source bytes.
  let nodes = 400000;
  function fits(node, depth = 0) {
    if (!node?.type) return true;
    if (--nodes < 0 || depth > 256) return false;
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (!fits(item, depth + 1)) return false;
      } else if (child?.type && !fits(child, depth + 1)) return false;
    }
    return true;
  }
  function walk(dir, depth) {
    let handle;
    try {
      handle = opendirSync(dir ? containedPath(root, dir, { source: true }) : root);
      const children = [];
      for (let entry; (entry = handle.readSync());) {
        if (--entries < 0) { limit(); break; }
        if (!entry.isSymbolicLink() && !entry.name.startsWith(".")) children.push(entry);
      }
      const names = new Set(children.filter(entry => entry.isFile()).map(entry => entry.name));
      if (dir === "enter" && names.has("seo-check.mjs") && names.has("build.mjs")) return;
      const packageRoot = !dir || names.has("package.json") || /^(apps|packages)\/[^/]+$/.test(dir);
      const pages = /(?:^|\/)(?:app|pages)(?:\/|$)/.test(dir);
      for (const entry of children.sort((a, b) => a.name < b.name ? -1 : 1)) {
        const name = dir ? dir + "/" + entry.name : entry.name;
        if (entry.isDirectory()) {
          if (ignoredDir.test(entry.name) || packageRoot && generated.test(entry.name) ||
              !pages && /^(?:fixtures?|tests?|e2e|cypress)$/i.test(entry.name)) continue;
          if (depth < 16) walk(name, depth + 1); else limit();
        } else if (entry.isFile() && !ignoredFile.test(entry.name) &&
            (script.test(name) || /\.(?:vue|svelte|astro|mdx?|html?)$/i.test(name))) {
          try {
            memberName(name.replace(/[\[\]]/g, "_"));
            files.set(name, sourceFile(name));
          } catch { limit(); }
        }
      }
    } catch { limit(); } finally { handle?.closeSync(); }
  }
  function sourceFile(name) {
    let code, program, readOnce = false, parsed = false;
    function read() {
      if (readOnce) return code;
      readOnce = true;
      if (!bytes) { limit(); return; }
      try {
        const data = regularBytes(containedPath(root, name, { source: true }), Math.min(bytes, 512 * 1024));
        bytes -= data.length;
        code = data.toString("utf8");
      } catch { limit(); }
      return code;
    }
    function getProgram() {
      if (parsed || !script.test(name)) return program;
      parsed = true;
      if (read() === undefined) return;
      if (nodes <= 0) { limit(); return; }
      try {
        const plugins = ["typescript", "decorators-legacy"];
        if (!/\.[cm]?ts$/i.test(name)) plugins.push("jsx");
        const tree = parseProgram(code, { sourceType: "unambiguous", plugins, attachComment: false });
        if (fits(tree)) program = tree;
        else limit();
      } catch { limit(); }
      return program;
    }
    return { name, read, getProgram };
  }
  walk("", 0);
  return files;
}

// Resolve only literal imports in the enumerated tree. No dependency lookup,
// module evaluation, traversal into build output or probing the filesystem.
function localModule(files, from, source) {
  if (typeof source !== "string" || !/^(?:@\/|\.\.?\/)/.test(source) || /[\\%?#\0]/.test(source)) return;
  const stem = source.startsWith("@/") ? path.posix.join("src", source.slice(2)) : path.posix.join(path.posix.dirname(from), source);
  if (stem.startsWith("../") || stem === ".." || path.posix.isAbsolute(stem)) return;
  if (files.has(stem)) return files.get(stem);
  // TS source often uses the emitted JavaScript extension in ESM imports.
  if (/\.[cm]?jsx?$/.test(stem)) return files.get(stem.replace(/j(sx?)$/, "t$1")) ?? files.get(stem.replace(/\.js$/, ".tsx"));
  for (const base of [stem, stem + "/index"]) {
    for (const ext of extensions) if (files.has(base + ext)) return files.get(base + ext);
  }
}

function scopeOf(file, parent, body = []) {
  const bindings = new Map();
  const scope = { file, parent, bindings };
  // Only immutable direct bindings can participate in route expressions.
  // A local declaration shadows the same name in an enclosing module.
  for (const statement of body) {
    const decl = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
    if (decl?.type === "ImportDeclaration" && decl.importKind !== "type") {
      for (const item of decl.specifiers) {
        if (item.importKind === "type") continue;
        const imported = item.type === "ImportNamespaceSpecifier" ? "*" : item.imported?.name ?? "default";
        bindings.set(item.local.name, { source: decl.source.value, imported });
      }
    } else if (decl?.type === "VariableDeclaration") {
      for (const item of decl.declarations) {
        if (item.id.type !== "Identifier") continue;
        bindings.set(item.id.name, decl.kind === "const" ? { node: item.init, scope } : null);
      }
    } else if (decl?.id?.name) bindings.set(decl.id.name, null);
  }
  return scope;
}

function binding(scope, name) {
  for (let current = scope; current; current = current.parent) {
    if (current.bindings.has(name)) return current.bindings.get(name);
  }
}

function importedName(scope, node) {
  const object = node?.object ?? node;
  const item = binding(scope, object?.name);
  if (item?.imported === "*") return { source: item.source, imported: property(node) ?? node.property?.name };
  return item;
}

// Build the module graph lazily. The parser and component analysis share the
// same reads with file-based discovery. A route value is never executed.
export function sourceRoutes(root, add, limit, visitFile) {
  const files = sources(root, limit);
  const resolveFile = (from, specifier) => localModule(files, from, specifier);
  const analyze = sourceAnalyzer(resolveFile, limit);
  const modules = new Map();
  function moduleScope(file) {
    if (!file) return;
    if (modules.has(file)) return modules.get(file);
    const body = file.getProgram()?.body ?? [];
    const scope = scopeOf(file, undefined, body);
    scope.exports = new Map();
    modules.set(file, scope);
    for (const item of body) {
      if (item.type === "ExportDefaultDeclaration") scope.exports.set("default", { node: item.declaration, scope });
      const assignment = item.expression;
      if (assignment?.type === "AssignmentExpression" && assignment.operator === "=" &&
          assignment.left.object?.name === "module" && property(assignment.left) === "exports") {
        scope.exports.set("default", { node: assignment.right, scope });
      }
      if (item.type !== "ExportNamedDeclaration") continue;
      for (const decl of item.declaration?.declarations ?? []) {
        if (decl.id.name) scope.exports.set(decl.id.name, scope.bindings.get(decl.id.name));
      }
      for (const entry of item.specifiers) {
        const name = entry.local?.name;
        scope.exports.set(entry.exported.name, item.source
          ? { source: item.source.value, imported: name } : scope.bindings.get(name));
      }
    }
    return scope;
  }
  let references = 100000;
  function ref(entry, scope, depth) {
    if (!entry || ++depth > 40) return;
    if (entry.source) {
      const target = moduleScope(resolveFile(scope.file.name, entry.source));
      return ref(target?.exports.get(entry.imported), target, depth);
    }
    return resolve(entry.node, entry.scope, depth);
  }
  function resolve(node, scope, depth = 0) {
    if (!node) return;
    if (--references < 0 || depth > 40) { limit(); return; }
    if (wrappers.has(node.type)) return resolve(node.expression, scope, depth + 1);
    if (node.type === "Identifier") return ref(binding(scope, node.name), scope, depth);
    if (node.type === "CallExpression" && node.callee.name === "require" && node.arguments.length === 1 &&
        node.arguments[0].type === "StringLiteral" && binding(scope, "require") === undefined) {
      return ref({ source: node.arguments[0].value, imported: "default" }, scope, depth);
    }
    if (node.type === "MemberExpression") {
      const name = property(node);
      if (typeof name !== "string") return;
      const entry = binding(scope, node.object.name);
      if (entry?.imported === "*") return ref({ ...entry, imported: name }, scope, depth);
      const object = resolve(node.object, scope, depth + 1);
      if (object?.node.type === "ObjectExpression") {
        const fields = object.node.properties;
        if (fields.some(field => field.computed || field.type === "SpreadElement")) return;
        return resolve(prop(fields, name), object.scope, depth + 1);
      }
      return;
    }
    return { node, scope };
  }
  function literal(expr, scope, depth = 0) {
    if (depth > 32) return;
    const value = resolve(expr, scope);
    if (!value) return;
    const { node, scope: context } = value;
    if (node.type === "StringLiteral") return node.value;
    if (node.type === "TemplateLiteral") {
      let result = node.quasis[0].value.cooked;
      for (const [i, part] of node.expressions.entries()) {
        const text = literal(part, context, depth + 1);
        if (text === undefined) return;
        result += text + node.quasis[i + 1].value.cooked;
        if (result.length > 2048) return;
      }
      return result;
    }
    if (node.type === "BinaryExpression" && node.operator === "+") {
      const left = literal(node.left, context, depth + 1);
      if (left === undefined) return;
      const right = literal(node.right, context, depth + 1);
      if (right !== undefined && left.length + right.length <= 2048) return left + right;
    }
  }

  // TanStack's code-based router attaches each child to an explicit
  // getParentRoute reference. A child path can start with "/" and still be
  // relative to its parent. An unknown parent must not create a root page.
  function tanstackPath(call, scope, depth = 0) {
    if (depth > 32 || call?.type !== "CallExpression") return;
    const helper = importedName(scope, call.callee);
    if (helper?.source !== "@tanstack/react-router") return;
    if (helper.imported === "createRootRoute") return "";
    if (helper.imported !== "createRoute") return;
    const config = resolve(call.arguments[0], scope);
    if (config?.node.type !== "ObjectExpression") return;
    const fields = config.node.properties;
    const parent = prop(fields, "getParentRoute");
    if (parent?.type !== "ArrowFunctionExpression") return;
    const target = resolve(parent.body, config.scope);
    if (!target) return;
    const base = tanstackPath(target.node, target.scope, depth + 1);
    if (base === undefined) return;
    const path = prop(fields, "path");
    if (!path) return base;
    const suffix = literal(path, config.scope);
    if (suffix === undefined || suffix.length + base.length > 2048) return;
    return base.replace(/\/+$/, "") + "/" + suffix.split("/").filter(Boolean)
      .map(p => p === "$" ? "*" : p.replace(/^\$([\w-]+)$/, ":$1")).join("/");
  }

  // Discover declaration roots first. A child array can be exported in one
  // file and mounted by several parents in others. Never emit its members at
  // the site root as a side effect of the order in which files were read.
  const records = new Map();
  const adopted = new Set();
  const active = new Set();
  function route(node, scope, depth, router = false) {
    if (active.has(node)) { limit(); return; }
    if (records.has(node)) return records.get(node);
    let fields = [], pathValue, nested, component, index = false, container = false, registry = false, weak = false;
    if (node.type === "JSXElement") {
      const tag = node.openingElement.name;
      const alias = importedName(scope, tag);
      if (tag.name !== "Route" && !(reactRouter.has(alias?.source) && alias.imported === "Route")) return;
      fields = node.openingElement.attributes;
      pathValue = prop(fields, "path");
      index = fields.some(f => key(f) === "index" && (!f.value || resolve(f.value, scope)?.node.value === true));
      nested = [...node.children, prop(fields, "children")];
    } else if (node.type === "ObjectExpression") {
      fields = node.properties;
      const keys = new Set(fields.map(key));
      const has = (...list) => list.some(name => keys.has(name));
      if (has("method", "href", "onClick", "to", "operationId", "handler")) return;
      const pattern = has("pattern") && has("load", "redirectTo", "component", "Component", "element");
      const client = pattern || has("element", "Component", "component", "render", "lazy", "loader", "load", "redirectTo") || router && has("action");
      registry = !client && has("entries", "changeFrequency");
      weak = !client && !registry;
      if (weak && !has("children")) return;
      pathValue = prop(fields, pattern ? "pattern" : "path");
      index = resolve(prop(fields, "index"), scope)?.node.value === true;
      if (!pathValue && !index && !has("children")) return;
      nested = [prop(fields, "children")];
    } else if (node.type === "CallExpression") {
      const helper = importedName(scope, node.callee);
      if (helper?.source !== devRoutes) return;
      const [first, second, third, fourth] = node.arguments;
      switch (helper.imported) {
        case "route": pathValue = first; component = second; nested = [fourth ?? third]; break;
        case "index": index = true; component = first; nested = []; break;
        case "prefix": container = true; pathValue = first; nested = [second]; break;
        case "layout": container = true; component = first; nested = [third ?? second]; break;
        default: return;
      }
      if (!index && helper.imported !== "layout" && !pathValue) return;
    } else return;

    const result = { fields, pathValue, index, container, component, registry, scope, children: [] };
    records.set(node, result);
    active.add(node);
    for (const expression of nested) {
      expand(expression, scope, depth + 1, child => {
        adopted.add(child);
        result.children.push(child);
      }, router);
    }
    active.delete(node);
    // Navigation trees frequently have both path and children. Only promote
    // an otherwise ambiguous parent when its children declare actual routes.
    if (weak && !result.children.length) { records.delete(node); return; }
    return result;
  }
  function expand(expr, scope, depth, accept, router) {
    if (!expr || expr.type === "JSXText") return;
    if (depth > 128) return limit();
    const value = resolve(expr, scope);
    if (!value) return;
    const { node, scope: context } = value;
    if (node.type === "SpreadElement") return expand(node.argument, context, depth + 1, accept, router);
    if (node.type === "CallExpression") {
      const helper = importedName(context, node.callee);
      const name = helper?.source && reactRouter.has(helper.source) ? helper.imported : node.callee.name;
      if (name === "createRoutesFromElements" || name === "createRoutesFromChildren") {
        return expand(node.arguments[0], context, depth + 1, accept, true);
      }
    }
    if (node.type === "ArrayExpression" || node.type === "JSXFragment") {
      if (active.has(node)) return limit();
      active.add(node);
      for (const item of node.elements ?? node.children) {
        if (references <= 0) { limit(); break; }
        expand(item, context, depth + 1, accept, router);
      }
      active.delete(node);
      return;
    }
    const child = route(node, context, depth, router);
    if (child) accept(child);
  }
  // A table may be collected before we see which router consumes it. Keep
  // explicit browser uses when the same table is also used in memory.
  const nonPathRoots = new Set(), browserRoots = new Set();
  function collect(node, scope, depth = 0, roots) {
    if (!node?.type) return;
    if (depth > 128) return limit();
    if (node.type === "ConditionalExpression" || node.type === "LogicalExpression") return;
    if (node.type === "BlockStatement") scope = scopeOf(scope.file, scope, node.body);
    if (Array.isArray(node.params)) {
      scope = scopeOf(scope.file, scope);
      for (const param of node.params) {
        if (param.name) scope.bindings.set(param.name, null);
        for (const field of param.properties ?? []) if (field.value?.name) scope.bindings.set(field.value.name, null);
      }
    }
    if (node.type === "CallExpression") {
      const helper = importedName(scope, node.callee);
      const name = helper?.source && reactRouter.has(helper.source) ? helper.imported : node.callee.name;
      if (helper?.source === "@tanstack/react-router" && helper.imported === "createRoute") {
        const path = tanstackPath(node, scope);
        if (path === undefined) return limit();
        const fields = resolve(node.arguments[0], scope)?.node.properties;
        if (fields && prop(fields, "path") && !/^\/(?:api|_next)(?:\/|$)/.test(path)) {
          const declaration = clientDeclaration(fields);
          add(path, declaration, () => analyze({ file: scope.file, fields }, declaration));
        }
        return;
      }
      if (["createBrowserRouter", "createHashRouter", "createMemoryRouter", "useRoutes"].includes(name)) {
        const targets = name === "createHashRouter" || name === "createMemoryRouter" ? nonPathRoots : roots ?? browserRoots;
        expand(node.arguments[0], scope, depth + 1, child => targets.add(child), true);
        return;
      }
    }
    if (node.type === "JSXElement") {
      const tag = node.openingElement.name;
      const alias = importedName(scope, tag);
      const name = reactRouter.has(alias?.source) ? alias.imported : tag.name;
      if (name === "HashRouter" || name === "MemoryRouter") roots = nonPathRoots;
      if (name === "BrowserRouter") roots = browserRoots;
    }
    if (roots && node.type === "JSXExpressionContainer" && node.expression.type === "Identifier") {
      expand(node.expression, scope, depth + 1, child => roots.add(child), true);
      return;
    }
    const record = route(node, scope, depth);
    if (record) { roots?.add(record); return; }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) for (const item of child) collect(item, scope, depth + 1, roots);
      else if (child?.type) collect(child, scope, depth + 1, roots);
    }
  }

  for (const file of files.values()) {
    const { name, read, getProgram } = file;
    visitFile?.(name, read, fields => analyze({ file, fields }), getProgram);
    if (script.test(name) && /\.layout\s*===?/.test(read() ?? "")) analyze.indexLayouts(file);
    if (!script.test(name) || !/\b(?:path|pattern|Route|createBrowserRouter|createHashRouter|createMemoryRouter|useRoutes)\b|@react-router\/dev\/routes/.test(read() ?? "")) continue;
    const program = getProgram();
    if (program) collect(program, moduleScope(file));
  }

  let remaining = 2048;
  function emit(record, base, parent, depth, layouts = []) {
    if (depth > 128 || --remaining < 0) return limit();
    const { fields, pathValue, index, container, component, registry, scope, children } = record;
    const relative = pathValue ? literal(pathValue, scope) : "";
    if (relative === undefined || /^(?:[a-z][\w+.-]*:|\/\/)|\$\{/i.test(relative)) return limit();
    const value = relative.startsWith("/") ? relative : (base.replace(/\/+$/, "") + "/" + relative).replace(/\/+$/, "") || "/";
    if (value.length > 2048) return limit();
    if (/^\/(?:api|_next)(?:\/|$)/.test(value)) return;
    const declaration = registry ? undefined : clientDeclaration(fields, parent);
    const source = { file: scope.file, fields };
    if (component) {
      const specifier = literal(component, scope);
      source.file = specifier ? resolveFile(scope.file.name, specifier.startsWith(".") ? specifier : "./" + specifier) : undefined;
      source.fields = undefined;
    }
    const ancestors = component || fields.length ? [...layouts, source] : layouts;
    // Index children own the page at the parent's path.
    for (const child of children) {
      if (remaining <= 0) return limit();
      emit(child, value, declaration, depth + 1, ancestors);
    }
    if (container || !index && !pathValue) return;
    const indexing = literal(prop(fields, "indexing"), scope);
    const isPublic = indexing === "index" || literal(prop(fields, "access"), scope) === "public";
    add(value, declaration, () => analyze(source, declaration, layouts), indexing === "noindex", isPublic);
  }
  for (const record of records.values()) {
    if (!adopted.has(record) && (!nonPathRoots.has(record) || browserRoots.has(record))) emit(record, "/", undefined, 0);
  }
}
