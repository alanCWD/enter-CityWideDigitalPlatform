// Babel supplies lexical binding and JSX path resolution. Imports can only
// resolve through the bounded, symlink-free file index from route discovery.
// No project Babel config, module loader, plugin or application code runs.
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
let parser, t, traverse;

// Use the same installed Babel distribution for parsing and traversal.
// A missing optional source-analysis dependency must not abort an HTML audit.
export function parseProgram(code, options) {
  if (!parser) {
    try {
      t = require("next/dist/compiled/babel/types");
      traverse = require("next/dist/compiled/babel/traverse").default;
      parser = require("next/dist/compiled/babel/parser");
    } catch {
      t = require("@babel/types");
      traverse = require("@babel/traverse").default;
      parser = require("@babel/parser");
    }
  }
  return parser.parse(code, options).program;
}

export function unwrap(p) {
  while (p?.isJSXExpressionContainer() || p?.isTSAsExpression() || p?.isTSSatisfiesExpression() ||
         p?.isTSNonNullExpression() || p?.isParenthesizedExpression()) p = p.get("expression");
  return p;
}

export function returned(fn) {
  const body = fn.get("body");
  if (!body.isBlockStatement()) return unwrap(body);
  // Ignore early loading/error returns and nested render callbacks.
  const last = body.get("body").at(-1);
  if (last?.isReturnStatement()) return unwrap(last.get("argument"));
}

// For table-driven routers, use only a literal layout selector. Associate
// the renderer with its own route table via the imported route type. Avoid
// inferring any relationships from file, page or layout component names.
function selectWrapper(fn, layout) {
  const param = fn.node.params[0];
  const statements = fn.get("body.body");
  for (const item of statements) {
    if (item.isVariableDeclaration()) continue;
    if (item.isReturnStatement()) return item.get("argument");
    if (!item.isIfStatement() || item.node.alternate) return;
    const cond = item.node.test;
    if (!t.isBinaryExpression(cond, { operator: "===" }) || !t.isStringLiteral(cond.right) ||
        !t.isMemberExpression(cond.left, { computed: false }) || cond.left.object.name !== param.name ||
        cond.left.property.name !== "layout") return;
    if (cond.right.value !== layout) continue;
    const branch = item.get("consequent");
    const end = branch.isBlockStatement() ? branch.get("body").at(-1) : branch;
    if (!end?.isReturnStatement()) return;
    const result = end.get("argument");
    // A conditional guard may wrap exactly the same page in both branches.
    if (!result.isConditionalExpression()) return result;
    const alternative = result.node.alternate;
    if (t.isIdentifier(alternative) && result.node.consequent.children?.some(child =>
      t.isJSXExpressionContainer(child) && t.isIdentifier(child.expression, { name: alternative.name }))) {
      return result.get("alternate");
    }
    return;
  }
}

export function componentGraph(resolveFile, limit) {
  const modules = new Map(), owners = new WeakMap(), fields = new WeakMap(), functions = new WeakMap();
  const layoutFunctions = new Map(), starExports = new Map();
  function inspect(file) {
    if (!file) return;
    if (modules.has(file)) return modules.get(file);
    const program = file.getProgram();
    if (!program) return;
    const exports = new Map();
    modules.set(file, undefined);
    try {
      traverse(t.file(program), {
        Program(p) { owners.set(p.node, file); },
        FunctionDeclaration(p) { functions.set(p.node, p); },
        ObjectExpression(p) { fields.set(p.node.properties, p); },
        JSXOpeningElement(p) { fields.set(p.node.attributes, p); },
        ExportDefaultDeclaration(p) { exports.set("default", p.get("declaration")); },
        ExportAllDeclaration(p) {
          if (p.node.exportKind === "type") return;
          // Multiple wildcard sources can disagree about an export.
          starExports.set(file, starExports.has(file) ? null : p.node.source.value);
        },
        ExportNamedDeclaration(p) {
          if (p.node.exportKind === "type") return;
          const decl = p.get("declaration");
          if (decl.isFunctionDeclaration()) exports.set(decl.node.id.name, decl);
          if (decl.isVariableDeclaration({ kind: "const" })) {
            for (const item of decl.get("declarations")) if (item.node.id.name) exports.set(item.node.id.name, item.get("init"));
          }
          for (const spec of p.get("specifiers")) {
            if (spec.isExportSpecifier() && spec.node.exportKind !== "type") exports.set(spec.node.exported.name, spec);
          }
        },
      });
    } catch { limit(); return; }
    modules.set(file, exports);
    return exports;
  }

  function owner(p) {
    return owners.get(p.scope.getProgramParent().path.node);
  }
  function imported(p, source, name) {
    let file = resolveFile(owner(p).name, source);
    for (let depth = 0; file && depth <= 24; depth++) {
      const exports = inspect(file);
      if (!exports || exports.has(name) || name === "default") return exports?.get(name);
      const star = starExports.get(file);
      if (!star) return;
      file = resolveFile(file.name, star);
    }
  }
  function resolve(value, depth = 0) {
    const p = unwrap(value);
    if (!p?.node || depth > 24) return;
    const follow = next => resolve(next, depth + 1);
    if (p.isIdentifier() || p.isJSXIdentifier()) {
      const binding = p.scope.getBinding(p.node.name);
      if (!binding?.constant) return;
      const target = binding.path;
      if (target.isFunctionDeclaration()) return target;
      if (target.isVariableDeclarator() && target.get("id").isIdentifier()) return follow(target.get("init"));
      if (target.isImportSpecifier() || target.isImportDefaultSpecifier()) {
        if (target.parent.importKind === "type" || target.node.importKind === "type") return;
        return follow(imported(p, target.parent.source.value, target.node.imported?.name ?? "default"));
      }
      return;
    }
    if (p.isExportSpecifier()) {
      return follow(p.parent.source ? imported(p, p.parent.source.value, p.node.local.name) : p.get("local"));
    }
    if (p.isJSXMemberExpression() || p.isMemberExpression({ computed: false })) {
      const binding = p.scope.getBinding(p.node.object.name);
      if (binding?.path.isImportNamespaceSpecifier() && binding.path.parent.importKind !== "type") {
        return follow(imported(p, binding.path.parent.source.value, p.node.property.name));
      }
      return;
    }
    if (p.isCallExpression()) {
      const fn = p.node.callee, arg = p.get("arguments.0");
      if (t.isImport(fn) && arg?.isStringLiteral()) return follow(imported(p, arg.node.value, "default"));
      const name = t.isIdentifier(fn) ? fn.name : fn.object?.name === "React" && fn.property?.name;
      if (["lazy", "dynamic", "memo", "forwardRef"].includes(name)) return follow(arg);
      return;
    }
    if (p.isArrowFunctionExpression() && p.node.body.type === "CallExpression" &&
        p.node.body.callee.type === "Import") return follow(p.get("body"));
    return p;
  }

  function entry(source) {
    const exports = inspect(source.file);
    if (!source.fields) return resolve(exports?.get("default") ?? exports?.get("Component"));
    const expr = fields.get(source.fields);
    if (!expr) return;
    const attrs = expr.get(expr.isObjectExpression() ? "properties" : "attributes");
    const field = attrs.find(item => !item.node.computed && ["element", "Component", "component", "render", "lazy", "load"]
      .includes(item.node.key?.name ?? item.node.key?.value ?? item.node.name?.name));
    if (!field) return;
    const result = resolve(field.isObjectMethod() ? field : field.get("value"));
    // Unresolved placeholders must not hide evidence from a file route.
    if (result?.isJSXElement() && /^[A-Z]/.test(result.node.openingElement.name.name) &&
        !result.node.children.length && !resolve(result.get("openingElement.name"))) return;
    return result;
  }

  function indexLayouts(file) {
    const program = file.getProgram();
    if (!program) return;
    const imports = new Map();
    for (const decl of program.body) {
      if (!t.isImportDeclaration(decl)) continue;
      for (const spec of decl.specifiers) {
        if (spec.imported?.name) imports.set(spec.local.name, { name: spec.imported.name, source: decl.source.value });
      }
    }
    for (const item of program.body) {
      const fn = t.isExportNamedDeclaration(item) ? item.declaration : item;
      if (!t.isFunctionDeclaration(fn) || !fn.id || !fn.body.body.some(s =>
        t.isIfStatement(s) && s.test.left?.property?.name === "layout")) continue;
      const typeName = fn.params[0]?.typeAnnotation?.typeAnnotation?.typeName?.name;
      const spec = imports.get(typeName);
      if (!spec) continue;
      const table = resolveFile(file.name, spec.source);
      if (!table) continue;
      if (!layoutFunctions.has(table)) layoutFunctions.set(table, new Map());
      const types = layoutFunctions.get(table);
      // More than one renderer for a type is ambiguous.
      types.set(spec.name, types.has(spec.name) ? null : { file, fn });
    }
  }
  function layout(source) {
    const record = fields.get(source.fields);
    if (!record?.isObjectExpression()) return;
    const tag = record.get("properties").find(p => p.node.key?.name === "layout" && !p.node.computed);
    if (!tag) return;
    const value = resolve(tag.get("value"));
    if (!value?.isStringLiteral()) return value;
    const annotation = record.findParent(p => p.isVariableDeclarator())?.node.id.typeAnnotation?.typeAnnotation;
    const type = annotation?.elementType?.typeName?.name ?? annotation?.typeParameters?.params[0]?.typeName?.name;
    const match = layoutFunctions.get(source.file)?.get(type);
    if (!match || !inspect(match.file)) return;
    const p = functions.get(match.fn);
    if (p) return resolve(selectWrapper(p, value.node.value));
  }
  // Follow resolved JSX bindings, including local re-exports. This walk has
  // its own budget: navigation and layout widgets may render analytics, but
  // their content must never become evidence for page headings or images.
  let analyticsBudget = 500000;
  function hasEnterAnalytics(entry) {
    const visited = new Set();
    function visit(expr, depth) {
      const p = unwrap(expr);
      if (!p?.node || visited.has(p.node)) return false;
      if (depth > 40 || --analyticsBudget < 0 || visited.size >= 4096) { limit(); return false; }
      visited.add(p.node);
      const next = item => visit(item, depth + 1);
      if (p.isFunction()) {
        const file = owner(p);
        if (/^(?:src\/)?enter\/analytics(?:\/index)?\.[cm]?[jt]sx?$/.test(file?.name) &&
            resolve(inspect(file)?.get("EnterAnalytics"))?.node === p.node) return true;
        return next(returned(p));
      }
      if (p.isIdentifier()) return next(resolve(p));
      if (p.isArrayExpression()) return p.get("elements").some(next);
      if (p.isJSXElement()) {
        const tag = p.get("openingElement.name");
        if (tag.node.name === "template") return false;
        if ((!tag.node.name || /^[A-Z]/.test(tag.node.name)) && next(resolve(tag))) return true;
      } else if (!p.isJSXFragment()) return false;
      return p.get("children").some(next);
    }
    return visit(entry, 0);
  }
  function nextLayouts(file) {
    const app = /^(?:src\/)?app\//.exec(file?.name);
    const pages = /^(?:src\/)?pages\//.exec(file?.name);
    if (pages) return [resolveFile(pages[0] + "index.tsx", "./_app")].filter(Boolean);
    const result = [];
    if (app && /\/page\.[jt]sx?$/.test(file.name)) {
      let dir = path.posix.dirname(file.name);
      while (dir.length >= app[0].length - 1) {
        const shared = resolveFile(dir + "/page.tsx", "./layout");
        if (shared) result.unshift(shared);
        dir = path.posix.dirname(dir);
      }
    }
    return result;
  }

  return { inspect, entry, resolve, layout, nextLayouts, indexLayouts, hasEnterAnalytics };
}
