// Receives a signed staff handoff from the CityWide dashboard.
//
// POST { token: "<HS256 JWT>" }
//   → 200 { session_token: "<one-time Supabase token>" }
//   → 4xx/5xx { error: "<code>" }
//
// The token is verified with CWD_HANDOFF_SECRET (never sent to the browser) and
// the email must be on the staff handoff allowlist. A missing staff account is
// created without a password, then a one-time magic-link token is returned for
// the browser to exchange for a real session. No token or email is logged.
//
// This file is deliberately self-contained: the deployer bundles only the
// function entry file, so the token rules live here and are exported for tests.

export const HANDOFF_ISSUER = "citywidedigital.ca";
export const HANDOFF_AUDIENCE = "cwd-gbp-sync";
export const MAX_LIFETIME_SECONDS = 180;
export const MAX_AGE_SECONDS = 180;
export const CLOCK_SKEW_SECONDS = 30;
export const MAX_TOKEN_LENGTH = 4096;

export type HandoffClaims = {
  iss: string;
  aud: string;
  email: string;
  iat: number;
  exp: number;
};

export type HandoffFailure =
  | "malformed"
  | "unsupported_alg"
  | "bad_signature"
  | "bad_issuer"
  | "bad_audience"
  | "bad_email"
  | "bad_times"
  | "expired"
  | "too_old"
  | "issued_in_future"
  | "not_yet_valid"
  | "lifetime_too_long";

export type HandoffResult =
  | { ok: true; claims: HandoffClaims }
  | { ok: false; reason: HandoffFailure };

function base64UrlToBytes(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function decodeJsonObject(bytes: Uint8Array): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Normalized staff email, or null when the claim is not a plain address. */
export function normalizeHandoffEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function numericDate(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * Verify signature and the agreed claims. `nowSeconds` is injectable so the
 * time rules can be tested without waiting.
 */
export async function verifyHandoffToken(
  token: unknown,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<HandoffResult> {
  if (typeof token !== "string") return { ok: false, reason: "malformed" };
  const raw = token.trim();
  if (!raw || raw.length > MAX_TOKEN_LENGTH) return { ok: false, reason: "malformed" };
  const parts = raw.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) return { ok: false, reason: "malformed" };

  const headerBytes = base64UrlToBytes(parts[0]);
  const payloadBytes = base64UrlToBytes(parts[1]);
  const signature = base64UrlToBytes(parts[2]);
  if (!headerBytes || !payloadBytes || !signature) return { ok: false, reason: "malformed" };

  const header = decodeJsonObject(headerBytes);
  if (!header) return { ok: false, reason: "malformed" };
  if (header.alg !== "HS256" || header.crit !== undefined) {
    return { ok: false, reason: "unsupported_alg" };
  }

  let validSignature = false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    validSignature = await crypto.subtle.verify(
      "HMAC",
      key,
      signature,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
  } catch {
    return { ok: false, reason: "bad_signature" };
  }
  if (!validSignature) return { ok: false, reason: "bad_signature" };

  const payload = decodeJsonObject(payloadBytes);
  if (!payload) return { ok: false, reason: "malformed" };

  if (payload.iss !== HANDOFF_ISSUER) return { ok: false, reason: "bad_issuer" };

  const audience = payload.aud;
  const audienceMatches =
    audience === HANDOFF_AUDIENCE ||
    (Array.isArray(audience) && audience.length === 1 && audience[0] === HANDOFF_AUDIENCE);
  if (!audienceMatches) return { ok: false, reason: "bad_audience" };

  const email = normalizeHandoffEmail(payload.email);
  if (!email) return { ok: false, reason: "bad_email" };

  const iat = numericDate(payload.iat);
  const exp = numericDate(payload.exp);
  if (iat === null || exp === null) return { ok: false, reason: "bad_times" };

  const lifetime = exp - iat;
  if (lifetime <= 0) return { ok: false, reason: "bad_times" };
  if (lifetime > MAX_LIFETIME_SECONDS) return { ok: false, reason: "lifetime_too_long" };
  if (nowSeconds >= exp) return { ok: false, reason: "expired" };
  if (nowSeconds - iat > MAX_AGE_SECONDS) return { ok: false, reason: "too_old" };
  if (iat > nowSeconds + CLOCK_SKEW_SECONDS) return { ok: false, reason: "issued_in_future" };

  if (payload.nbf !== undefined) {
    const nbf = numericDate(payload.nbf);
    if (nbf === null) return { ok: false, reason: "bad_times" };
    if (nbf > nowSeconds + CLOCK_SKEW_SECONDS) return { ok: false, reason: "not_yet_valid" };
  }

  return { ok: true, claims: { iss: HANDOFF_ISSUER, aud: HANDOFF_AUDIENCE, email, iat, exp } };
}

/** Test seam: sign a token with the same rules the dashboard uses. */
export async function signHandoffToken(
  secret: string,
  payload: Record<string, unknown>,
): Promise<string> {
  const header = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })),
  );
  const body = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${header}.${body}`),
  );
  return `${header}.${body}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

// ── HTTP handler ────────────────────────────────────────────────────────────

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const reject = (error: string, status: number, reason: string) => {
  // The reason is a fixed code; never an email, token or secret.
  console.warn(`staff-handoff rejected: ${reason}`);
  return json({ error }, status);
};

export async function handleHandoffRequest(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const secret = Deno.env.get("CWD_HANDOFF_SECRET") ?? "";
  if (!secret.trim()) {
    console.error("staff-handoff: CWD_HANDOFF_SECRET is not configured");
    return json({ error: "not_configured" }, 503);
  }
  if (secret.trim().length < 32) {
    // Not fatal: the shared value is whatever both sides stored. Say so once
    // per request so a weak key is visible to operators without blocking the
    // handoff contract.
    console.warn("staff-handoff: the shared key is shorter than 32 characters");
  }

  const body = await req.json().catch(() => null);
  const token = body && typeof body === "object" ? (body as { token?: unknown }).token : null;

  const verified = await verifyHandoffToken(token, secret);
  if (!verified.ok) {
    // Signature and claim failures are deliberately indistinguishable.
    return reject("invalid_token", 401, verified.reason);
  }

  const email = verified.claims.email;
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  try {
    // Loaded inside the handler so this file stays importable by the token
    // tests without a remote module.
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 1) The allowlist is the only authorization source for a handoff.
    const allow = await admin
      .from("staff_handoff_allowlist")
      .select("email, role, active")
      .eq("email", email)
      .maybeSingle();
    if (allow.error) {
      console.error(`staff-handoff: allowlist lookup failed (${allow.error.code ?? "unknown"})`);
      return json({ error: "server_error" }, 500);
    }
    if (!allow.data || !allow.data.active) return reject("not_staff", 403, "not_allowlisted");

    const role = allow.data.role === "super_admin" ? "super_admin" : "agency_staff";

    // 2) Find the account through the service-role directory view. Escape LIKE
    // wildcards so an address containing "_" or "%" matches only itself.
    const emailPattern = email.replace(/[\\%_]/g, (character) => `\\${character}`);
    const findAccount = async () => {
      const result = await admin
        .from("workspace_member_directory")
        .select("id, banned_until")
        .ilike("email", emailPattern)
        .limit(1)
        .maybeSingle();
      if (result.error) throw new Error(`directory_lookup_failed:${result.error.code ?? "unknown"}`);
      return result.data as { id: string; banned_until: string | null } | null;
    };

    let account = await findAccount();
    if (account?.banned_until && new Date(account.banned_until).getTime() > Date.now()) {
      return reject("account_disabled", 403, "account_banned");
    }

    if (!account) {
      // No password is ever created. The signed handoff attests the address.
      const created = await admin.auth.admin.createUser({ email, email_confirm: true });
      if (created.error || !created.data?.user) {
        const existing = await findAccount().catch(() => null);
        if (!existing) {
          console.error("staff-handoff: account creation failed");
          return json({ error: "server_error" }, 500);
        }
        account = existing;
      } else {
        account = { id: created.data.user.id, banned_until: null };
      }
    }

    const userId = account.id;

    // Confirm the address so the magic-link exchange is accepted. The handoff
    // itself is the proof that the dashboard authenticated this person.
    const confirmed = await admin.auth.admin.updateUserById(userId, { email_confirm: true });
    if (confirmed.error) {
      console.error("staff-handoff: could not confirm the account email");
      return json({ error: "server_error" }, 500);
    }

    // 3) Grant the allowlisted role. Existing roles are preserved. In this app
    // the admin screens and is_admin() check the `admin` role, so an explicitly
    // chosen super admin receives that role too; the label must mean the same
    // access it means for existing super admins.
    const rolesToGrant =
      role === "super_admin"
        ? [
            { user_id: userId, role: "super_admin" },
            { user_id: userId, role: "admin" },
          ]
        : [{ user_id: userId, role }];
    const granted = await admin
      .from("user_roles")
      .upsert(rolesToGrant, { onConflict: "user_id,role", ignoreDuplicates: true });
    if (granted.error) {
      console.error("staff-handoff: role grant failed");
      return json({ error: "server_error" }, 500);
    }

    // 4) One-time session token. generateLink does not send any email.
    const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
    const sessionToken = link.data?.properties?.hashed_token;
    if (link.error || !sessionToken) {
      if (link.error?.status === 429 || /rate limit/i.test(link.error?.message ?? "")) {
        return reject("rate_limited", 429, "session_token_rate_limited");
      }
      console.error("staff-handoff: session token generation failed");
      return json({ error: "server_error" }, 500);
    }

    return json({ session_token: sessionToken }, 200);
  } catch (error) {
    // Keep the fixed code in the log, never the email or the token.
    console.error(`staff-handoff: ${(error as Error).message}`);
    return json({ error: "server_error" }, 500);
  }
}

// Node imports this module for the token tests; only Deno serves HTTP.
if (typeof Deno !== "undefined") {
  Deno.serve(handleHandoffRequest);
}
