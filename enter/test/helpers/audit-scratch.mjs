import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Chromium's Unix sockets need a scratch path of at most 60 bytes, but the test
// cwd and the TMPDIR that `pnpm test` sets (<repo>/.test-runtime) can be longer.
// Use os.tmpdir() when it is short enough, otherwise /tmp.
export function shortAuditScratchRoot(t) {
  const base = Buffer.byteLength(tmpdir()) <= 32 || !existsSync("/tmp") ? tmpdir() : "/tmp";
  const root = mkdtempSync(path.join(base, "ea-"));
  const previous = process.env.ENTER_AUDIT_SCRATCH_ROOT;
  process.env.ENTER_AUDIT_SCRATCH_ROOT = root;
  t.after(() => {
    if (previous === undefined) delete process.env.ENTER_AUDIT_SCRATCH_ROOT;
    else process.env.ENTER_AUDIT_SCRATCH_ROOT = previous;
    rmSync(root, { recursive: true, force: true });
  });
  return root;
}
