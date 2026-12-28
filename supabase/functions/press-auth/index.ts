// CityWide dashboard → CityWide Digital Press SSO.
//
// Routes (relative to this function's URL):
//   GET  /health   — liveness, no data
//   POST /         — Press verification. Authorization: Bearer <dashboard API key>
//                    body { token }. Verifies a short-lived single-use token and
//                    returns the tenant, user, role and brand contract.
//   POST /issue    — Dashboard browser starts a Press sign-in. Authorization is the
//                    signed-in user's session JWT, body { action: "issue", tenant_id? }.
//                    Returns { redirect_url } or a tenant selection list.
//
// The verify route authenticates its own API key (scope press:auth) and the
// issue route authenticates the dashboard user inside this function, so the
// platform gateway JWT check is off (see supabase/config.toml).
//
// This file is deliberately self-contained: the deployer bundles only the
// function entry file. The exported pure helpers are covered by
// tests/press-auth/lib.test.ts.

// ── Pure Press SSO rules ────────────────────────────────────────────────────

export const TOKEN_PREFIX = "cwd_press_";
export const TOKEN_TTL_SECONDS = 120;
export const MAX_TOKEN_LENGTH = 256;
export const DEFAULT_PRESS_ORIGIN = "https://press.citywidedigital.ca";

export type PressRole = "owner" | "editor" | "author";
export type PressPlanCode = "starter" | "pro" | "brands";

const ROLE_RANK: Record<PressRole, number> = { owner: 3, editor: 2, author: 1 };

export function higherPressRole(a: PressRole | null, b: PressRole | null): PressRole | null {
  if (!a) return b;
  if (!b) return a;
  return ROLE_RANK[a] >= ROLE_RANK[b] ? a : b;
}

/** Portal members are mapped to the closest Press role. Unknown portal roles
 *  remain the lowest role rather than being granted publishing rights. */
export function portalRoleToPress(role: string): PressRole {
  switch (role.trim().toLowerCase()) {
    case "owner":
      return "owner";
    case "admin":
    case "manager":
    case "editor":
    case "staff":
    case "agent":
      return "editor";
    default:
      return "author";
  }
}

/** Dashboard account roles, used only when the user is explicitly linked to
 *  the tenant through a client membership or portal account. */
export function appRoleToPress(role: string): PressRole {
  switch (role.trim().toLowerCase()) {
    case "super_admin":
    case "admin":
    case "agency":
    case "client_admin":
      return "owner";
    case "agency_staff":
    case "client":
      return "editor";
    case "client_user":
    default:
      return "author";
  }
}

/** Highest role from every explicit link the user has to the tenant. */
export function resolvePressRole(portalRoles: string[], appRoles: string[]): PressRole {
  let role: PressRole | null = null;
  for (const value of portalRoles) role = higherPressRole(role, portalRoleToPress(value));
  for (const value of appRoles) role = higherPressRole(role, appRoleToPress(value));
  return role ?? "author";
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function displayName(meta: unknown, email: string): string {
  if (meta && typeof meta === "object") {
    const record = meta as Record<string, unknown>;
    for (const key of ["full_name", "name"]) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value.trim().slice(0, 120);
    }
  }
  const local = email.split("@")[0] ?? "";
  return local.replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim() || "CityWide user";
}

function shortHash(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 6).padStart(6, "0");
}

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Human-facing URL slug for a Press tenant. Human-readable CRM ids are kept;
 *  UUID ids use the slugified client name so public newsroom paths do not
 *  expose machine identifiers. Other non-slug ids get a short id suffix. */
export function tenantSlug(id: string, name: string): string {
  const rawId = id.trim();
  const isUuid = UUID_RE.test(rawId);
  if (!isUuid && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rawId) && rawId.length <= 80) return rawId;

  const base = slugify(name);
  if (isUuid && base) return base;
  return `${base || "tenant"}-${shortHash(rawId)}`;
}

/** Press plans accepted by the handoff contract. Unknown dashboard plan names
 *  are omitted so Press keeps its own existing plan rather than guessing. */
export function planCodeFor(plan: string | null | undefined): PressPlanCode | null {
  if (plan === null || plan === undefined) return null;
  const value = plan.trim().toLowerCase();
  if (!value) return null;
  if (value.includes("starter")) return "starter";
  if (value.includes("brand")) return "brands";
  if (/\bpro\b/.test(value) || value.includes("professional")) return "pro";
  return null;
}

function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") return null;
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.pathname !== "/") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Allowlist of Press origins the dashboard may redirect to. */
export function allowedPressOrigins(raw?: string): string[] {
  const configured = (raw ?? "")
    .split(",")
    .map((value) => normalizeOrigin(value))
    .filter((value): value is string => Boolean(value));
  const unique = [...new Set(configured)];
  return unique.length ? unique : [DEFAULT_PRESS_ORIGIN];
}

/** The configured Press origin only if it is on the allowlist. */
export function selectPressOrigin(rawAllowed?: string, rawApp?: string): string {
  const allowed = allowedPressOrigins(rawAllowed);
  const app = rawApp ? normalizeOrigin(rawApp) : null;
  return app && allowed.includes(app) ? app : allowed[0];
}

export function buildPressRedirectUrl(origin: string, token: string): string {
  const url = new URL("/workspace", origin);
  url.searchParams.set("dashboard_token", token);
  return url.toString();
}

export function generatePressToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const encoded = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${TOKEN_PREFIX}${encoded}`;
}

export function isTokenShapeValid(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const token = value.trim();
  if (token.length > MAX_TOKEN_LENGTH) return false;
  return new RegExp(`^${TOKEN_PREFIX}[A-Za-z0-9_-]{20,200}$`).test(token);
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function extractBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = header.trim().match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() || null : null;
}

// ── Runtime helpers ──────────────────────────────────────────────────────────

const SERVICE = "cwd-press-auth";
const VERSION = "1.4";
const RATE_LIMIT = 60;
const WINDOW_MS = 60_000;
const ISSUE_LIMIT = 12;
const LOG_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

type SqlValue = string | number | null;
type Row = Record<string, SqlValue>;

interface BunnyCell { type: string; value?: string }

function env(name: string): string {
  const deno = (globalThis as {
    Deno?: { env?: { get: (key: string) => string | undefined } };
  }).Deno;
  return deno?.env?.get(name) ?? "";
}

// Loaded lazily so importing this file in Node for the pure-rule tests does not
// fetch the remote Supabase module.
let dbClient: {
  // The Supabase client module is loaded dynamically, so its generated types
  // are not available to this self-contained function.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  auth: any;
} | null = null;

async function getDb() {
  if (dbClient) return dbClient;
  const supabaseUrl = env("SUPABASE_URL");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) throw new Error("Supabase service configuration is missing");
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  dbClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return dbClient!;
}

function bunnyHttpBase(raw: string): string {
  let url = raw.trim().replace(/\/$/, "");
  url = url.replace(/^libsql:\/\//i, "https://");
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url;
}

async function execMany(stmts: Array<{ sql: string; args?: SqlValue[] }>): Promise<Row[][]> {
  const bunnyToken = env("BUNNY_DB_AUTH_TOKEN");
  const bunnyUrl = env("BUNNY_DB_URL");
  if (!bunnyToken) throw new Error("BUNNY_DB_AUTH_TOKEN not configured");
  const base = bunnyHttpBase(bunnyUrl);
  if (!bunnyUrl.trim() || base === "https:") throw new Error("BUNNY_DB_URL not configured");

  const res = await fetch(`${base}/v2/pipeline`, {
    method: "POST",
    headers: { "Authorization": `Bearer ${bunnyToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [
        ...stmts.map((s) => ({
          type: "execute",
          stmt: {
            sql: s.sql,
            args: (s.args ?? []).map((value) =>
              value === null || value === undefined
                ? { type: "null" }
                : typeof value === "number"
                ? { type: "integer", value: String(value) }
                : { type: "text", value: String(value) }
            ),
          },
        })),
        { type: "close" },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Bunny HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);

  const data = await res.json() as {
    results: Array<{
      type: string;
      response?: { result?: { cols: Array<{ name: string }>; rows: BunnyCell[][] } };
      error?: { message: string };
    }>;
  };

  const out: Row[][] = [];
  for (let i = 0; i < stmts.length; i += 1) {
    const result = data.results?.[i];
    if (!result) throw new Error("Bunny returned an incomplete pipeline response");
    if (result.type === "error" || result.error) throw new Error(result.error?.message ?? "bunny error");
    const cols = result.response?.result?.cols ?? [];
    const rows = (result.response?.result?.rows ?? []).map((cells) => {
      const row: Row = {};
      cols.forEach((col, index) => {
        const cell = cells[index];
        if (!cell || cell.type === "null") row[col.name] = null;
        else if (cell.type === "integer" || cell.type === "float") row[col.name] = Number(cell.value);
        else row[col.name] = cell.value ?? null;
      });
      return row;
    });
    out.push(rows);
  }
  return out;
}

async function exec(sql: string, args: SqlValue[] = []): Promise<Row[]> {
  return (await execMany([{ sql, args }]))[0];
}

const nowIso = () => new Date().toISOString();

const CLIENT_COLUMNS = "id, name, plan, status, agency_id, gbp_connection_id";

let bootstrapped = false;
async function bootstrap(): Promise<void> {
  if (bootstrapped) return;
  for (const sql of [
    "ALTER TABLE clients ADD COLUMN plan TEXT",
    "ALTER TABLE clients ADD COLUMN agency_id TEXT NOT NULL DEFAULT 'citywide'",
  ]) {
    try { await exec(sql); } catch { /* column already exists */ }
  }
  bootstrapped = true;
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => "?").join(",");
}

async function loadClientsByIds(ids: string[]): Promise<Row[]> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return [];
  return await exec(
    `SELECT ${CLIENT_COLUMNS} FROM clients WHERE id IN (${placeholders(unique.length)}) ORDER BY id ASC`,
    unique,
  );
}

async function loadClientsByConnections(connectionIds: string[]): Promise<Row[]> {
  const unique = [...new Set(connectionIds.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return [];
  return await exec(
    `SELECT ${CLIENT_COLUMNS} FROM clients WHERE gbp_connection_id IN (${placeholders(unique.length)}) ORDER BY id ASC`,
    unique,
  );
}

interface AccessibleTenant {
  client: Row;
  role: PressRole;
}

function tenantIdentity(client: Row) {
  const id = String(client.id);
  const name = String(client.name ?? "").trim() || id;
  return { id, name, slug: tenantSlug(id, name) };
}

function tenantSummary(client: Row, role: PressRole) {
  return { ...tenantIdentity(client), role };
}

async function resolveAccessibleTenants(userId: string): Promise<AccessibleTenant[]> {
  const db = await getDb();
  const [membershipsRes, portalRes, rolesRes] = await Promise.all([
    db.from("client_memberships").select("client_id").eq("user_id", userId),
    db.from("portal_users").select("connection_id, role").eq("user_id", userId),
    db.from("user_roles").select("role").eq("user_id", userId),
  ]);
  if (membershipsRes.error) throw new Error(membershipsRes.error.message);
  if (portalRes.error) throw new Error(portalRes.error.message);
  if (rolesRes.error) throw new Error(rolesRes.error.message);

  const membershipIds = (membershipsRes.data ?? [])
    .map((row: { client_id?: string }) => String(row.client_id ?? ""))
    .filter(Boolean);
  const portalLinks = (portalRes.data ?? []) as Array<{ connection_id?: string; role?: string }>;
  const connectionIds = portalLinks.map((link) => String(link.connection_id ?? "")).filter(Boolean);

  const [membershipClients, connectionClients] = await Promise.all([
    loadClientsByIds(membershipIds),
    loadClientsByConnections(connectionIds),
  ]);

  const byId = new Map<string, { client: Row; portalRoles: string[] }>();
  for (const client of membershipClients) {
    byId.set(String(client.id), { client, portalRoles: [] });
  }

  const clientByConnection = new Map<string, Row>();
  for (const client of connectionClients) {
    const connectionId = client.gbp_connection_id === null ? "" : String(client.gbp_connection_id);
    if (connectionId && !clientByConnection.has(connectionId)) {
      clientByConnection.set(connectionId, client);
    }
  }

  for (const link of portalLinks) {
    const connectionId = String(link.connection_id ?? "");
    const client = clientByConnection.get(connectionId);
    if (!client) continue;
    const id = String(client.id);
    const entry = byId.get(id) ?? { client, portalRoles: [] };
    entry.portalRoles.push(String(link.role ?? ""));
    byId.set(id, entry);
  }

  const appRoles = (rolesRes.data ?? [])
    .map((row: { role?: string }) => String(row.role ?? ""))
    .filter(Boolean);

  return [...byId.values()]
    .map((entry) => ({ client: entry.client, role: resolvePressRole(entry.portalRoles, appRoles) }))
    .sort((a, b) => {
      const byName = String(a.client.name ?? "").localeCompare(String(b.client.name ?? ""));
      return byName || String(a.client.id).localeCompare(String(b.client.id));
    });
}

/** Re-checks that the user still has an explicit link to this client and
 *  returns their current Press role. */
async function resolveRoleForClient(userId: string, client: Row): Promise<PressRole | null> {
  const db = await getDb();
  const clientId = String(client.id);
  const connectionId = client.gbp_connection_id === null ? "" : String(client.gbp_connection_id);

  const membershipRes = await db
    .from("client_memberships")
    .select("client_id")
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .maybeSingle();
  if (membershipRes.error) throw new Error(membershipRes.error.message);
  const hasMembership = Boolean(membershipRes.data);

  let portalRole: string | null = null;
  if (connectionId) {
    const portalRes = await db
      .from("portal_users")
      .select("role")
      .eq("user_id", userId)
      .eq("connection_id", connectionId)
      .maybeSingle();
    if (portalRes.error) throw new Error(portalRes.error.message);
    portalRole = portalRes.data ? String((portalRes.data as { role?: string }).role ?? "") : null;
  }
  if (!hasMembership && portalRole === null) return null;

  const rolesRes = await db.from("user_roles").select("role").eq("user_id", userId);
  if (rolesRes.error) throw new Error(rolesRes.error.message);
  const appRoles = (rolesRes.data ?? [])
    .map((row: { role?: string }) => String(row.role ?? ""))
    .filter(Boolean);

  return resolvePressRole(portalRole === null ? [] : [portalRole], appRoles);
}

// ── HTTP helpers ─────────────────────────────────────────────────────────────

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });

const apiError = (status: number, code: string, message: string, extraHeaders: Record<string, string> = {}) =>
  json({ error: code, message }, status, extraHeaders);

function routeOf(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  const index = parts.indexOf("press-auth");
  if (index < 0) return "";
  return parts.slice(index + 1).join("/");
}

type BadKeyHint = "jwt" | "key_id" | "other";

function extractApiKey(req: Request, body?: Record<string, unknown>): {
  key: string | null;
  present: boolean;
  hint: BadKeyHint | null;
} {
  const headerValues = [...req.headers.values()].map((value) => value.trim()).filter(Boolean);
  const bodyValues: string[] = [];
  if (body) {
    for (const name of ["api_key", "apiKey", "dashboard_api_key", "dashboardApiKey", "key"]) {
      const value = body[name];
      if (typeof value === "string" && value.trim()) bodyValues.push(value.trim());
    }
  }
  const values = [...headerValues, ...bodyValues];
  const candidates: string[] = [];

  for (const raw of values) {
    const bearer = extractBearerToken(raw);
    const candidate = (bearer ?? raw).trim().replace(/^['"]|['"]$/g, "").trim();
    if (!candidate) continue;
    candidates.push(candidate);
    // The Press backend may send its own Supabase Authorization header alongside
    // the dashboard key, so look for the workspace key marker in every value.
    const index = candidate.indexOf("cwd_");
    if (index >= 0) {
      const match = candidate.slice(index).match(/^cwd_[^\s"',;]+/);
      if (match) return { key: match[0], present: true, hint: null };
    }
  }

  const present = ["authorization", "x-api-key", "apikey"].some((name) => Boolean(req.headers.get(name))) ||
    bodyValues.length > 0;
  if (!present) return { key: null, present: false, hint: null };
  if (candidates.some((value) => value.startsWith("eyJ"))) return { key: null, present: true, hint: "jwt" };
  if (candidates.some((value) => value.startsWith("key_"))) return { key: null, present: true, hint: "key_id" };
  return { key: null, present: true, hint: "other" };
}

interface KeyContext { keyId: string; agencyId: string }

type AuthFailureReason =
  | "missing_key"
  | "bad_prefix_jwt"
  | "bad_prefix_key_id"
  | "bad_prefix_other"
  | "unknown_key"
  | "revoked_key"
  | "wrong_scope"
  | "inactive_workspace";

interface AuthFailure {
  response: Response;
  reason: AuthFailureReason;
}

async function authenticateApiKey(req: Request, body?: Record<string, unknown>): Promise<KeyContext | AuthFailure> {
  const db = await getDb();
  const extracted = extractApiKey(req, body);
  if (!extracted.key) {
    if (!extracted.present) {
      return {
        response: apiError(401, "unauthorized", "Missing API key"),
        reason: "missing_key",
      };
    }
    const reason: AuthFailureReason = extracted.hint === "jwt"
      ? "bad_prefix_jwt"
      : extracted.hint === "key_id"
      ? "bad_prefix_key_id"
      : "bad_prefix_other";
    return {
      response: apiError(401, "unauthorized", "Invalid API key"),
      reason,
    };
  }
  const key = extracted.key;

  const hash = await sha256Hex(key);
  const { data, error } = await db
    .from("api_keys")
    .select("id, agency_id, scopes, revoked_at")
    .eq("key_hash", hash)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) {
    return {
      response: apiError(401, "unauthorized", "Invalid API key"),
      reason: "unknown_key",
    };
  }
  if (data.revoked_at) {
    return {
      response: apiError(401, "unauthorized", "Invalid API key"),
      reason: "revoked_key",
    };
  }

  const scopes = String(data.scopes ?? "").split(/[,\s]+/).filter(Boolean);
  if (!scopes.includes("press:auth")) {
    return {
      response: apiError(403, "forbidden", "This API key is not authorized for Press SSO"),
      reason: "wrong_scope",
    };
  }

  const agencyRows = await exec(
    "SELECT status FROM agencies WHERE id = ? LIMIT 1",
    [String(data.agency_id)],
  );
  const status = String(agencyRows[0]?.status ?? "active").toLowerCase();
  if (["cancelled", "canceled", "suspended", "archived"].includes(status)) {
    return {
      response: apiError(403, "forbidden", "This workspace is no longer active"),
      reason: "inactive_workspace",
    };
  }

  return { keyId: String(data.id), agencyId: String(data.agency_id) };
}

async function logRequest(
  keyId: string | null,
  route: string,
  method: string,
  status: number,
  durationMs: number,
): Promise<void> {
  try {
    const db = await getDb();
    await db.from("api_requests").insert({
      key_id: keyId,
      route,
      method,
      status,
      duration_ms: Math.round(durationMs),
    });
    if (Math.random() < 0.02) {
      const cutoff = new Date(Date.now() - LOG_RETENTION_MS).toISOString();
      await db.from("api_requests").delete().lt("created_at", cutoff);
    }
  } catch (error) {
    console.error("press-auth request log failed:", (error as Error).message);
  }
}

async function rateCheck(keyId: string): Promise<Response | null> {
  const db = await getDb();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { data, error } = await db
    .from("api_requests")
    .select("created_at")
    .eq("key_id", keyId)
    .eq("route", "press.verify")
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(RATE_LIMIT);
  if (error) throw new Error(error.message);

  const recent = data ?? [];
  if (recent.length < RATE_LIMIT) return null;

  const oldestAt = Date.parse(String(recent[0]?.created_at));
  const elapsed = Number.isNaN(oldestAt) ? WINDOW_MS : Date.now() - oldestAt;
  const retryAfter = Math.max(1, Math.ceil((WINDOW_MS - elapsed) / 1000));
  return apiError(429, "rate_limited", `Rate limit exceeded: ${RATE_LIMIT} requests per minute`, {
    "Retry-After": String(retryAfter),
  });
}

// ── Issue a Press sign-in token from the dashboard ──────────────────────────

async function issuePressToken(req: Request, body: Record<string, unknown>): Promise<Response> {
  const db = await getDb();
  const jwt = extractBearerToken(req.headers.get("Authorization"));
  if (!jwt) return apiError(401, "unauthorized", "Sign in to the CityWide dashboard first");

  const { data: userData, error: userError } = await db.auth.getUser(jwt);
  if (userError || !userData?.user) return apiError(401, "unauthorized", "Invalid dashboard session");

  const user = userData.user;
  const email = normalizeEmail(user.email);
  if (!email) return apiError(401, "unauthorized", "Your dashboard account has no email address");

  const requestedTenant = typeof body.tenant_id === "string" ? body.tenant_id.trim().slice(0, 160) : "";
  const accessible = await resolveAccessibleTenants(user.id);
  if (accessible.length === 0) {
    return apiError(403, "no_tenant", "Your dashboard account is not linked to a client workspace.");
  }

  let selected: AccessibleTenant | undefined;
  if (requestedTenant) {
    selected = accessible.find((tenant) => String(tenant.client.id) === requestedTenant);
    if (!selected) {
      return apiError(403, "tenant_not_accessible", "This client workspace is not available to your account.");
    }
  } else if (accessible.length === 1) {
    selected = accessible[0];
  } else {
    return json({
      selection_required: true,
      tenants: accessible.map((tenant) => tenantSummary(tenant.client, tenant.role)),
    });
  }

  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { count, error: countError } = await db
    .from("press_sso_tokens")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", since);
  if (countError) throw new Error(countError.message);
  if ((count ?? 0) >= ISSUE_LIMIT) {
    return apiError(429, "rate_limited", "Too many Press sign-in attempts. Try again in a minute.");
  }

  const token = generatePressToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_SECONDS * 1000).toISOString();
  const { error: insertError } = await db.from("press_sso_tokens").insert({
    token_hash: tokenHash,
    user_id: user.id,
    client_id: String(selected.client.id),
    expires_at: expiresAt,
  });
  if (insertError) throw new Error(insertError.message);

  // Best-effort cleanup of long-expired tokens. The single-use check only
  // relies on used_at and expires_at, so cleanup cannot affect a live sign-in.
  try {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await db.from("press_sso_tokens").delete().lt("expires_at", cutoff);
  } catch { /* cleanup is best-effort */ }

  const origin = selectPressOrigin(env("PRESS_ALLOWED_ORIGINS"), env("PRESS_APP_ORIGIN"));
  return json({
    redirect_url: buildPressRedirectUrl(origin, token),
    expires_in: TOKEN_TTL_SECONDS,
  });
}

// ── Verify a Press sign-in token from the Press backend ─────────────────────

async function verifyPressToken(body: Record<string, unknown>): Promise<Response> {
  const db = await getDb();
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!isTokenShapeValid(token)) return apiError(401, "invalid_token", "Invalid or expired token");

  const tokenHash = await sha256Hex(token);
  const stamp = nowIso();
  const { data: tokenRow, error: tokenError } = await db
    .from("press_sso_tokens")
    .update({ used_at: stamp })
    .eq("token_hash", tokenHash)
    .is("used_at", null)
    .gt("expires_at", stamp)
    .select("user_id, client_id")
    .maybeSingle();
  if (tokenError) throw new Error(tokenError.message);
  if (!tokenRow) return apiError(401, "invalid_token", "Invalid or expired token");

  const userId = String(tokenRow.user_id);
  const { data: userData, error: userError } = await db.auth.admin.getUserById(userId);
  if (userError || !userData?.user) return apiError(401, "invalid_token", "Invalid or expired token");

  const user = userData.user;
  const email = normalizeEmail(user.email);
  if (!email) return apiError(401, "invalid_token", "Invalid or expired token");
  const bannedUntil = (user as { banned_until?: string | null }).banned_until;
  if (bannedUntil && Date.parse(bannedUntil) > Date.now()) {
    return apiError(401, "invalid_token", "Invalid or expired token");
  }

  const clients = await loadClientsByIds([String(tokenRow.client_id)]);
  const client = clients[0];
  if (!client) return apiError(401, "invalid_token", "Invalid or expired token");

  const role = await resolveRoleForClient(userId, client);
  if (!role) return apiError(401, "invalid_token", "Invalid or expired token");

  const tenant = tenantIdentity(client);
  const plan = planCodeFor(client.plan === null || client.plan === undefined ? null : String(client.plan));
  const tenantPayload = plan ? { ...tenant, plan_code: plan } : tenant;

  return json({
    tenant: tenantPayload,
    user: {
      id: userId,
      email,
      name: displayName(user.user_metadata, email),
    },
    role,
    brand: { name: tenant.name, slug: tenant.slug },
  });
}

// ── Server ──────────────────────────────────────────────────────────────────

export async function handlePressAuthRequest(req: Request): Promise<Response> {
  const startedAt = Date.now();
  const method = req.method.toUpperCase();
  const url = new URL(req.url);
  const pathRoute = routeOf(url.pathname);
  let logRoute = pathRoute === "health" ? "press.health" : "press.unknown";
  let keyId: string | null = null;

  const finish = async (res: Response): Promise<Response> => {
    await logRequest(keyId, logRoute, method, res.status, Date.now() - startedAt);
    return res;
  };

  if (method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (method === "GET" || method === "HEAD") {
    if (pathRoute === "" || pathRoute === "health" || pathRoute === "root") {
      logRoute = "press.health";
      return await finish(json({ ok: true, service: SERVICE, version: VERSION }));
    }
    return await finish(apiError(405, "method_not_allowed", "Only POST is supported"));
  }
  if (method !== "POST") {
    return await finish(apiError(405, "method_not_allowed", "Only POST is supported"));
  }

  try {
    if (!env("BUNNY_DB_URL").trim() || !env("BUNNY_DB_AUTH_TOKEN")) {
      return await finish(apiError(503, "not_configured", "Dashboard client database is not configured"));
    }
    await bootstrap();

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return await finish(apiError(400, "invalid_request", "Request body must be a JSON object"));
    }
    const record = body as Record<string, unknown>;

    if (pathRoute !== "" && pathRoute !== "root" && pathRoute !== "verify" && pathRoute !== "issue") {
      return await finish(apiError(404, "not_found", "Unknown route"));
    }

    if (pathRoute === "issue" || record.action === "issue") {
      logRoute = "press.issue";
      return await finish(await issuePressToken(req, record));
    }

    logRoute = "press.verify";
    const auth = await authenticateApiKey(req, record);
    if ("response" in auth) {
      // Keep the failure reason in the log route only; never log key material.
      logRoute = `press.verify.auth_${auth.reason}`;
      return await finish(auth.response);
    }
    keyId = auth.keyId;

    const limited = await rateCheck(auth.keyId);
    if (limited) return await finish(limited);

    const db = await getDb();
    try {
      await db.from("api_keys").update({ last_used_at: nowIso() }).eq("id", auth.keyId);
    } catch { /* last-used tracking is best-effort */ }

    return await finish(await verifyPressToken(record));
  } catch (error) {
    console.error("press-auth error:", (error as Error).message);
    return await finish(apiError(500, "internal_error", "Internal server error"));
  }
}

const deno = (globalThis as {
  Deno?: { serve?: (handler: (req: Request) => Response | Promise<Response>) => void };
}).Deno;
if (deno?.serve) deno.serve(handlePressAuthRequest);
