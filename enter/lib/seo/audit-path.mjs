export function encodeUnicodePath(pathname) {
  return pathname.replace(/[^\x00-\x7f]/gu, character => encodeURIComponent(character));
}

// The build inventory can contain Unicode filenames or their canonical UTF-8 URL spelling.
// Only non-ASCII characters are encoded. ASCII escapes must never introduce another path.
export function canonicalAuditPath(pathname) {
  const invalid = () => Object.assign(new Error("Audit route must be a concrete, canonical URL path"), { code: "AUDIT_TARGET_INVALID" });
  if (typeof pathname !== "string" || !pathname.startsWith("/") || pathname.includes("//")) throw invalid();
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { throw invalid(); }
  if (/[?#\[\]\\\s\p{C}]/u.test(decoded) || decoded.split("/").some(part => part === "." || part === "..")) throw invalid();
  const encoded = encodeUnicodePath(decoded);
  if ((pathname.includes("%") && pathname !== encoded) || Buffer.byteLength(encoded) > 2048 ||
      new URL("http://127.0.0.1" + encoded).pathname !== encoded) throw invalid();
  return encoded;
}

// Only spelling differences within the same path keep the original sample.
export function sameRoutePath(a, b) {
  return canonicalAuditPath(a).replace(/\/$/, "") === canonicalAuditPath(b).replace(/\/$/, "");
}

// A client may decorate the displayed URL after the exact document loads.
// The destination of a real document request must still match exactly.
export function sameDisplayURL(expected, displayed) {
  if (displayed === expected) return true;
  if (typeof displayed !== "string" || !(displayed.startsWith(expected + "?") || displayed.startsWith(expected + "#"))) return false;
  return !/^#(?:!|[/\\]|%2f|%5c)/i.test(new URL(displayed).hash);
}

// Indexing and access are independent on the original, readable document.
export function directNoindex(view) {
  return view.status === "index_issue" && view.readable === true && view.http_status === 200 &&
    !view.final_origin && !view.final_path && !view.final_status && view.issues.length === 1 && view.issues[0] === "noindex";
}
