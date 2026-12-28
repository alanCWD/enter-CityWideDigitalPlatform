// The lab observes one navigation, never an interaction or the whole lifetime
// of the page. Count navigation time against the window, not from DOM ready.
export const PAINT_WINDOW_MS = 4000;

// Executed in an isolated world in the verified top frame. Buffered entries
// also cover paints before the document became readable. Do not export node
// identities, page text or URLs, or try to guess the purpose of a text block.
function snapshot() {
  if (document.visibilityState !== "visible") return null;
  const fcp = performance.getEntriesByName("first-contentful-paint", "paint")[0]?.startTime;
  const now = performance.now();
  const valid = time => Number.isFinite(time) && time > 0 && time <= now;
  if (!valid(fcp)) return null;
  const result = { method: "browser-paint-v1", observed_ms: Math.ceil(now), fcp_ms: Math.max(1, Math.round(fcp)) };
  try {
    if (!globalThis.PerformanceObserver?.supportedEntryTypes?.includes("largest-contentful-paint")) return result;
    const observer = new PerformanceObserver(() => {});
    try {
      observer.observe({ type: "largest-contentful-paint", buffered: true });
      const lcp = observer.takeRecords().at(-1)?.startTime;
      if (valid(lcp)) result.lcp_ms = Math.max(1, Math.round(lcp));
    } finally {
      observer.disconnect();
    }
  } catch { /* LCP observation is optional. Preserve the valid FCP. */ }
  return result;
}

export async function readFirstScreen(send, frame, loaderId) {
  // Ignore a different document even if a client navigation returned to the
  // original URL. Paint timing is optional and must not veto an access check.
  if (!loaderId || frame.loaderId !== loaderId) return;
  try {
    const { executionContextId } = await send("Page.createIsolatedWorld", { frameId: frame.id, worldName: "enter-first-screen" });
    const { result } = await send("Runtime.evaluate", {
      expression: "(" + snapshot.toString() + ")()", contextId: executionContextId, returnByValue: true,
    });
    const value = result?.value;
    if (value && value.observed_ms <= 20000) return value;
  } catch { /* Unsupported browser or a frame detached during collection. */ }
}
