export const PAGE_TIMEOUT_MS = 15 * 60 * 1000;

// A caller may impose an earlier absolute cancellation deadline. Elapsed
// time on a previous URL never consumes the next URL's allowance.
export function pageBudget(timeoutMs, hostDeadline = process.env.ENTER_SEO_ROUTE_DEADLINE_MS) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > PAGE_TIMEOUT_MS) throw new Error(`Audit timeout must be 1000..${PAGE_TIMEOUT_MS} milliseconds`);
  if (hostDeadline && (!/^\d+$/.test(hostDeadline) || !Number.isSafeInteger(Number(hostDeadline)))) throw new Error("Host route deadline must be a Unix timestamp in milliseconds");
  const until = hostDeadline ? Number(hostDeadline) : Infinity;
  return () => Math.min(PAGE_TIMEOUT_MS, until - Date.now());
}
