import { parseHTML } from "linkedom";
import { hasName, textOf } from "./dom.mjs";
import { headingCheck, imageAltCheck } from "./checks/semantics.mjs";
import { openGraphCheck } from "./checks/metadata.mjs";
import { componentGraph, returned, unwrap } from "./route-components.mjs";

const literal = node => ["StringLiteral", "JSXText"].includes(node?.type) ? node.value.trim() : undefined;
const present = node => !node ? undefined : literal(node) === "" || node.type === "NullLiteral" ? "issue" : "pass";
const key = field => !field.computed && (field.key?.name ?? field.key?.value ?? field.name?.name);
const prop = (fields, name) => fields?.find(field => key(field) === name)?.value;
const unwrapValue = node => node?.type === "JSXExpressionContainer" ? node.expression : node;

// Only the existence of a declaration is tested. Never evaluate a prop, a
// function or an expression, or copy strings from a project into the report.
function openGraph(node, mark) {
  for (const name of ["title", "description"]) mark("og:" + name, present(prop(node?.properties, name)));
}

function metadata(node, mark) {
  if (node?.type !== "ObjectExpression") return;
  const field = name => prop(node.properties, name);
  for (const name of ["title", "description", "robots"]) mark(name, present(field(name)));
  mark("canonical", present(prop(field("alternates")?.properties, "canonical")));
  openGraph(field("openGraph"), mark);
}

function checkRules(document, values, mark, uncertain) {
  const issues = new Set();
  const add = id => issues.add(id);
  const page = { document };
  headingCheck.page(page, {}, null, add);
  if (issues.has("semantic.h1.multiple")) mark("h1", "issue");
  const headings = document.querySelectorAll("h1,h2,h3,h4,h5,h6");
  if (headings.length && !uncertain.has("headings")) {
    if (issues.has("semantic.h1.missing")) mark("h1", "issue");
    if (headings.length > 1) mark("heading_order", issues.has("semantic.heading.skip") ? "issue" : "pass");
  }
  if (imageAltCheck.applies.page(page) === true) {
    imageAltCheck.page(page, {}, null, add);
    if (issues.has("semantic.img.alt_missing")) mark("image_alt", "issue");
    else if (!uncertain.has("image_alt")) mark("image_alt", "pass");
  }
  for (const anchor of document.querySelectorAll("a")) {
    if (anchor.hasAttribute("data-unknown")) continue;
    const named = textOf(anchor) || hasName(anchor) || anchor.querySelector('img[alt="x"]');
    mark("link_text", named ? "pass" : "issue");
  }
  // Both declarations must be observed. This source check never claims
  // that an image URL is reachable or that the actual OG values are valid.
  if (values.has("og:title") && values.has("og:description")) {
    const head = { ogTitle: values.get("og:title") === "pass", ogDescription: values.get("og:description") === "pass" };
    openGraphCheck.page({ head }, {}, null, add);
    mark("open_graph", issues.has("meta.og.incomplete") ? "issue" : "pass");
  }
  values.delete("og:title");
  values.delete("og:description");
}

// A small DOM made only of observed structure and presence markers lets us
// run the same semantic checks as on exported HTML. It is not a rendering.
// Leave out uncertain JSX, disconnected components, fallback props and other
// routes. The total walk budget also bounds repeated / recursive components.
export function sourceAnalyzer(resolveFile, limit) {
  const graph = componentGraph(resolveFile, limit);
  let total = 500000;
  function analyze(source, declaration, layouts = []) {
    const { document } = parseHTML("<html><body></body></html>");
    const values = new Map(), uncertain = new Set(), stack = new Set();
    let remaining = 4096, enterAnalytics = false;
    function mark(id, status) {
      if (status && values.get(id) !== "issue") values.set(id, status);
    }
    function visit(expr, parent, layout = false, props = new Map(), depth = 0) {
      if (!expr?.node || expr.isJSXEmptyExpression()) return;
      if (--remaining < 0 || --total < 0 || depth > 40) { limit(); uncertain.add("headings"); return; }
      const next = (value, target = parent, args = props) => visit(value, target, layout, args, depth + 1);
      const p = unwrap(expr);
      if (!p?.node) return;
      if (stack.has(p.node)) { uncertain.add("headings"); return; }
      if (p.isFunction()) {
        // Keep direct title assignments in this component, not in other exports.
        if (p.get("body").isBlockStatement()) {
          for (const statement of p.node.body.body) {
            const op = statement.expression;
            if (op?.type === "AssignmentExpression" && op.operator === "=" &&
                op.left.object?.name === "document" && op.left.property?.name === "title") mark("title", present(op.right));
          }
        }
        stack.add(p.node);
        next(returned(p));
        stack.delete(p.node);
        return;
      }
      if (p.isJSXFragment() || p.isArrayExpression()) {
        for (const child of p.get(p.isArrayExpression() ? "elements" : "children")) {
          if (remaining < 0 || total < 0) break;
          next(child);
        }
        return;
      }
      if (p.isIdentifier()) {
        const resolved = graph.resolve(p);
        if (resolved) return next(resolved);
      }
      if (p.isStringLiteral() || p.isJSXText() || p.isNumericLiteral()) {
        if (literal(p.node) !== "") parent.append("x");
        return;
      }
      if (!p.isJSXElement()) {
        if (!layout && (p.isConditionalExpression() || p.isLogicalExpression() ||
            p.isCallExpression() && p.node.callee.property?.name === "map")) uncertain.add("headings");
        parent.closest?.("a")?.setAttribute("data-unknown", "");
        return;
      }

      const opening = p.get("openingElement");
      const tag = opening.node.name.name;
      const attrs = opening.node.attributes;
      const spread = attrs.some(a => a.type === "JSXSpreadAttribute");
      const supplied = n => {
        if (n?.type === "Identifier" && props.has(n.name)) return props.get(n.name);
        if (n?.type === "MemberExpression" && !n.computed && props.has(n.object.name + "." + n.property.name)) {
          return props.get(n.object.name + "." + n.property.name);
        }
        return n;
      };
      const attr = name => supplied(unwrapValue(prop(attrs, name)));
      const text = name => literal(attr(name))?.toLowerCase();
      const field = name => present(attr(name)) ?? (spread ? undefined : "issue");
      const children = p.get("children");
      if (attrs.some(a => key(a) === "hidden" && !a.value) || text("aria-hidden") === "true") return;
      if (tag === "nav" || tag === "footer" || tag === "template" || layout && ["header", "aside", "img", "a"].includes(tag)) return;
      if (tag === "main" || tag === "article" || text("role") === "main") mark("main", "pass");
      if (tag === "title" || tag === "h1") {
        const items = children.map(c => supplied(unwrap(c)?.node)).filter(n => n && n.type !== "JSXEmptyExpression");
        const status = items.some(n => present(n) === "pass") || attr("children") || attr("dangerouslySetInnerHTML")
          ? "pass" : spread ? undefined : "issue";
        mark(tag, status);
      }
      if (tag === "meta") {
        if (["description", "robots"].includes(text("name"))) mark(text("name"), field("content"));
        if (["og:title", "og:description"].includes(text("property"))) mark(text("property"), field("content"));
      }
      if (tag === "link" && text("rel") === "canonical") mark("canonical", field("href"));
      if (tag === "script" && text("type") === "application/ld+json") {
        const body = attr("dangerouslySetInnerHTML") || children.some(item => present(unwrap(item)?.node) === "pass");
        mark("structured_data", body ? "pass" : spread ? undefined : "issue");
      }

      if (!tag || /^[A-Z]/.test(tag)) {
        const head = ["SEO", "Seo", "NextSeo"].includes(tag);
        const headingsKnown = !uncertain.has("headings");
        if (head) {
          for (const id of ["title", "description", "canonical"]) mark(id, present(attr(id)));
          if (attr("robots") || attr("noindex")) mark("robots", "pass");
          openGraph(attr("openGraph"), mark);
        }
        // A layout can contribute its wrappers but must not borrow content
        // from other screens or unrelated navigation widgets in its tree.
        if (!layout || depth === 0 || children.length || head) {
          const component = graph.resolve(opening.get("name"));
          if (component?.isFunction()) {
            const args = new Map();
            const param = component.node.params[0];
            if (param?.type === "ObjectPattern") {
              for (const item of param.properties) {
                if (item.value?.name && key(item) !== "children") args.set(item.value.name, attr(key(item)));
              }
            }
            if (param?.type === "Identifier") {
              for (const item of attrs) args.set(param.name + "." + key(item), attr(key(item)));
            }
            next(component, parent, args);
          } else if (!head && !layout && tag !== "Suspense" && tag !== "Fragment") {
            uncertain.add("headings");
            parent.closest?.("a")?.setAttribute("data-unknown", "");
          }
        }
        // Unknown metadata values do not introduce conditional body headings.
        if (head && headingsKnown) uncertain.delete("headings");
      }
      let target = parent;
      if (tag === "img" || tag === "a" || /^h[1-6]$/.test(tag)) {
        target = document.createElement(tag);
        parent.append(target);
        if (tag === "img") {
          if (attr("alt") && attr("alt").type !== "NullLiteral") target.setAttribute("alt", literal(attr("alt")) === "" ? "" : "x");
          else if (spread) { target.setAttribute("alt", ""); uncertain.add("image_alt"); }
        }
        if (tag === "a") {
          for (const name of ["aria-label", "title"]) if (present(attr(name)) === "pass") target.setAttribute(name, "x");
          if (attr("aria-labelledby") || spread || attr("dangerouslySetInnerHTML")) target.setAttribute("data-unknown", "");
        }
      }
      for (const child of children) {
        if (remaining < 0 || total < 0) break;
        next(child, target);
      }
    }

    function inspectEntry(component, layout = false) {
      enterAnalytics ||= graph.hasEnterAnalytics(component);
      visit(component, document.body, layout);
    }
    const entry = graph.entry(source);
    if (entry) {
      const ancestors = source.fields ? layouts : graph.nextLayouts(source.file).map(file => ({ file }));
      for (const ancestor of ancestors) {
        if (!ancestor.fields) metadata(graph.resolve(graph.inspect(ancestor.file)?.get("metadata"))?.node, mark);
        inspectEntry(graph.entry(ancestor), true);
      }
      if (source.fields) inspectEntry(graph.layout(source), true);
      else metadata(graph.resolve(graph.inspect(source.file)?.get("metadata"))?.node, mark);
      inspectEntry(entry);
      checkRules(document, values, mark, uncertain);
    }
    const checks = [];
    if (entry) checks.push({ id: "route_module", status: "pass" });
    if (declaration === "declared_restricted") checks.push({ id: "access_guard", status: "pass" });
    if (!checks.length) checks.push({ id: "route_module", status: "unknown" });
    for (const [id, status] of values) checks.push({ id, status });
    return { checks, enterAnalytics };
  }
  analyze.indexLayouts = graph.indexLayouts;
  return analyze;
}
