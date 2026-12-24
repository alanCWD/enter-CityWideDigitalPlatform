// Restaurant menu workspace backend.
//
// Actions:
//   list-restaurants  → restaurant connections + safe Google connection options
//   save-restaurant   → create/update a restaurant connection (staff only)
//   load-menu         → site menu + sync status (staff only)
//   save-menu         → replace the site menu, optionally update site settings
//   save-settings     → update the site menu settings only
//   sync              → check, push or pull through the site's menu-sync function
//
// Authorization: signed-in agency staff. The shared site token, Google refresh
// tokens and minted Google access tokens never leave the server.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const STAFF_ROLES = new Set(["super_admin", "agency_staff", "admin", "agency"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class SiteCallError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public googleStatus?: number,
  ) {
    super(message);
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

function asString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function asNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") return !["false", "0", "no"].includes(value.toLowerCase());
  return Boolean(value);
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    const text = value.trim();
    if (text.startsWith("[")) {
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) return parsed.map((item) => String(item).trim()).filter(Boolean);
      } catch {
        // Fall through to comma splitting.
      }
    }
    return text.split(",").map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

function normalizeSiteUrl(value: unknown, label: string, originOnly: boolean): string {
  const raw = asString(value);
  if (!raw) throw new SiteCallError(400, "invalid_restaurant", `${label} is required.`);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SiteCallError(400, "invalid_restaurant", `${label} must be a full https:// URL.`);
  }
  if (!/^https?:$/.test(url.protocol)) {
    throw new SiteCallError(400, "invalid_restaurant", `${label} must use http:// or https://.`);
  }
  if (url.username || url.password || url.hash) {
    throw new SiteCallError(400, "invalid_restaurant", `${label} must not contain a username, password or fragment.`);
  }
  return originOnly ? url.origin : `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

// The dashboard sends the shared site token to this address, so only an Enter
// Cloud functions base is acceptable. This prevents a stored value from
// redirecting the token to an arbitrary host.
function normalizeFunctionsBaseUrl(value: unknown): string {
  const raw = asString(value);
  if (!raw) throw new SiteCallError(400, "invalid_restaurant", "The site functions address is required.");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SiteCallError(400, "invalid_restaurant", "The site functions address must be a full https:// URL.");
  }
  const host = url.hostname.toLowerCase();
  const path = url.pathname.replace(/\/+$/, "");
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash ||
    path !== "/functions/v1" ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.supabase\.opentrust\.net$/.test(host)
  ) {
    throw new SiteCallError(
      400,
      "invalid_restaurant",
      "The site functions address must be an Enter Cloud https://…/functions/v1 address.",
    );
  }
  return `${url.origin}/functions/v1`;
}

function mapRestaurant(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    siteUrl: String(row.site_url ?? ""),
    menuPageUrl: String(row.menu_page_url ?? ""),
    functionsBaseUrl: String(row.functions_base_url ?? ""),
    gbpAccountId: row.gbp_account_id ? String(row.gbp_account_id) : null,
    gbpLocationId: row.gbp_location_id ? String(row.gbp_location_id) : null,
    gbpMenuName: String(row.gbp_menu_name ?? "Menu"),
    googleConnectionId: row.google_oauth_connection_id ? String(row.google_oauth_connection_id) : null,
    menuSourceCached: row.menu_source_cached === "google" ? "google" : row.menu_source_cached === "site" ? "site" : null,
    menuLastSyncedAt: row.menu_last_synced_at ? String(row.menu_last_synced_at) : null,
    menuSyncStatus: row.menu_sync_status === "ok" || row.menu_sync_status === "error" ? row.menu_sync_status : null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

async function callSite(
  restaurant: { functions_base_url: string },
  fn: "menu-admin" | "menu-sync",
  payload: Record<string, unknown>,
  timeoutMs = 30_000,
): Promise<Record<string, unknown>> {
  const token = Deno.env.get("CITYWIDE_DASHBOARD_TOKEN");
  if (!token) {
    throw new SiteCallError(
      503,
      "dashboard_token_missing",
      "The dashboard token is not configured for restaurant functions.",
    );
  }
  let base: string;
  try {
    base = normalizeFunctionsBaseUrl(restaurant.functions_base_url);
  } catch {
    throw new SiteCallError(422, "functions_url_missing", "This restaurant has no valid functions address.");
  }

  let response: Response;
  try {
    response = await fetch(`${base}/${fn}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-dashboard-token": token },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error",
    });
  } catch {
    throw new SiteCallError(504, "site_unreachable", "The restaurant site did not respond.");
  }

  const rawText = await response.text();
  let body: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(rawText);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  } catch {
    // Keep an empty body; status decides the error below.
  }
  const upstreamError = asString(body.error) ?? `The restaurant site returned ${response.status}.`;

  if (response.status === 401) {
    throw new SiteCallError(
      502,
      "site_auth_failed",
      "The site rejected the dashboard token. The dashboard and restaurant site tokens must match.",
    );
  }
  if (response.status === 503) {
    throw new SiteCallError(
      503,
      "site_not_configured",
      upstreamError || "Add the dashboard token secret to the restaurant site's Enter Cloud.",
    );
  }
  if (response.status === 409) {
    const code = asString(body.code);
    const settingsMissing = code === "settings_missing" || /settings|migration/i.test(upstreamError);
    throw new SiteCallError(
      409,
      settingsMissing ? "settings_missing" : "menu_source_mismatch",
      upstreamError || "The menu source does not allow that sync direction.",
    );
  }
  if (response.status === 400) {
    throw new SiteCallError(400, "invalid_menu", upstreamError);
  }
  if (response.status === 502) {
    const googleStatus = asNumberOrNull(body.google_status ?? body.googleStatus) ?? undefined;
    throw new SiteCallError(502, "google_error", upstreamError, googleStatus);
  }
  if (!response.ok) {
    const status = response.status >= 400 && response.status <= 599 ? response.status : 502;
    const googleStatus = asNumberOrNull(body.google_status ?? body.googleStatus) ?? undefined;
    throw new SiteCallError(status, "site_error", upstreamError, googleStatus);
  }
  return body;
}

async function mintGoogleAccessToken(refreshToken: string): Promise<string> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    throw new SiteCallError(503, "google_not_configured", "Google sign-in is not configured on the dashboard.");
  }

  let response: Response;
  try {
    response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new SiteCallError(502, "google_error", "Google did not respond while preparing the sync.");
  }

  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || !data.access_token) {
    const detail = asString(data.error_description) ?? asString(data.error) ?? "Google sign-in failed.";
    throw new SiteCallError(502, "google_error", `Google sign-in failed: ${detail}`, response.status);
  }
  return String(data.access_token);
}

function mapSettingFields(settings: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  if ("menuSource" in settings) {
    const source = settings.menuSource === "google" ? "google" : "site";
    mapped.menu_source = source;
  }
  if ("gbpAccountId" in settings) {
    const value = asString(settings.gbpAccountId);
    if (value && !/^\d+$/.test(value)) throw new SiteCallError(400, "invalid_settings", "The Google account ID must contain digits only.");
    mapped.gbp_account_id = value;
  }
  if ("gbpLocationId" in settings) {
    const value = asString(settings.gbpLocationId);
    if (value && !/^\d+$/.test(value)) throw new SiteCallError(400, "invalid_settings", "The Google location ID must contain digits only.");
    mapped.gbp_location_id = value;
  }
  if ("gbpMenuName" in settings) {
    const value = asString(settings.gbpMenuName) ?? "Menu";
    if (value.length > 80) throw new SiteCallError(400, "invalid_settings", "The Google menu name is too long.");
    mapped.gbp_menu_name = value;
  }
  if ("currency" in settings) {
    const value = (asString(settings.currency) ?? "").toUpperCase();
    if (!/^[A-Z]{3}$/.test(value)) throw new SiteCallError(400, "invalid_settings", "Use a three-letter menu currency code, for example CAD.");
    mapped.currency = value;
  }
  return mapped;
}

function mapCategoryForSite(raw: Record<string, unknown>) {
  const items = Array.isArray(raw.items) ? raw.items : [];
  return {
    ...(asString(raw.id) ? { id: asString(raw.id) } : {}),
    slug: asString(raw.slug) ?? "",
    title: asString(raw.title) ?? "",
    note: asString(raw.note),
    group_key: asString(raw.groupKey),
    sort_order: asNumberOrNull(raw.sortOrder) ?? 0,
    is_published: asBoolean(raw.isPublished, true),
    items: items.map((item) => mapItemForSite((item ?? {}) as Record<string, unknown>)),
  };
}

function mapItemForSite(raw: Record<string, unknown>) {
  return {
    ...(asString(raw.id) ? { id: asString(raw.id) } : {}),
    item_number: asNumberOrNull(raw.itemNumber),
    name: asString(raw.name) ?? "",
    description: asString(raw.description),
    price_cents: Math.max(0, Math.round(asNumberOrNull(raw.priceCents) ?? 0)),
    abv: asNumberOrNull(raw.abv),
    options: asStringArray(raw.options),
    tags: asStringArray(raw.tags),
    is_available: asBoolean(raw.isAvailable, true),
    sort_order: asNumberOrNull(raw.sortOrder) ?? 0,
  };
}

function normalizeMenuPayload(payload: Record<string, unknown>) {
  const settings = (payload.settings && typeof payload.settings === "object" ? payload.settings : {}) as Record<string, unknown>;
  const rawCategories = Array.isArray(payload.categories) ? payload.categories : [];

  const categories = rawCategories.map((entry, categoryIndex) => {
    const raw = (entry ?? {}) as Record<string, unknown>;
    const rawItems = Array.isArray(raw.items) ? raw.items : [];
    return {
      id: asString(raw.id) ?? undefined,
      slug: asString(raw.slug) ?? "",
      title: asString(raw.title) ?? asString(raw.name) ?? "",
      note: asString(raw.note),
      groupKey: asString(raw.group_key) ?? asString(raw.groupKey),
      sortOrder: asNumberOrNull(raw.sort_order ?? raw.sortOrder) ?? categoryIndex,
      isPublished: asBoolean(raw.is_published ?? raw.isPublished, true),
      items: rawItems.map((itemEntry, itemIndex) => {
        const item = (itemEntry ?? {}) as Record<string, unknown>;
        const price = asNumberOrNull(item.price_cents ?? item.priceCents);
        const priceCents = price ?? (asNumberOrNull(item.price) != null ? Math.round(Number(item.price) * 100) : 0);
        return {
          id: asString(item.id) ?? undefined,
          itemNumber: asNumberOrNull(item.item_number ?? item.itemNumber),
          name: asString(item.name) ?? "",
          description: asString(item.description),
          priceCents: Math.round(priceCents),
          abv: asNumberOrNull(item.abv),
          options: asStringArray(item.options),
          tags: asStringArray(item.tags),
          isAvailable: asBoolean(item.is_available ?? item.isAvailable, true),
          sortOrder: asNumberOrNull(item.sort_order ?? item.sortOrder) ?? itemIndex,
        };
      }).sort((a, b) => a.sortOrder - b.sortOrder),
    };
  }).sort((a, b) => a.sortOrder - b.sortOrder);

  const menuSource = (asString(settings.menu_source ?? settings.menuSource) === "google" ? "google" : "site") as "site" | "google";
  const currency = (asString(settings.currency) ?? "CAD").toUpperCase();

  return { settings, categories, menuSource, currency };
}

function normalizeSyncPayload(payload: Record<string, unknown>) {
  const settings = (payload.settings && typeof payload.settings === "object" ? payload.settings : payload) as Record<string, unknown>;
  const rawRuns = Array.isArray(payload.runs)
    ? payload.runs
    : Array.isArray(payload.menu_sync_runs)
      ? payload.menu_sync_runs
      : [];

  const runs = rawRuns.map((entry, index) => {
    const run = (entry ?? {}) as Record<string, unknown>;
    const statusValue = asString(run.status) ?? (run.ok === true ? "ok" : run.ok === false ? "error" : "unknown");
    return {
      id: asString(run.id) ?? `${index}-${asString(run.created_at ?? run.started_at) ?? index}`,
      action: asString(run.action) ?? asString(run.direction) ?? asString(run.kind) ?? "sync",
      status: statusValue.toLowerCase(),
      message: asString(run.message) ?? asString(run.error),
      createdAt: asString(run.created_at ?? run.createdAt ?? run.started_at ?? run.synced_at ?? run.ran_at),
      sections: asNumberOrNull(run.sections),
      items: asNumberOrNull(run.items),
    };
  });

  return {
    lastPushedAt: asString(settings.last_pushed_at ?? settings.lastPushedAt ?? settings.last_push_at),
    lastPulledAt: asString(settings.last_pulled_at ?? settings.lastPulledAt ?? settings.last_pull_at),
    status: asString(settings.sync_status ?? settings.status),
    message: asString(settings.sync_message ?? settings.message ?? settings.last_message),
    runs,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, code: "method_not_allowed", error: "Only POST is supported." }, 405);

  let admin: ReturnType<typeof createClient> | null = null;

  try {
    const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!bearer) return json({ ok: false, code: "unauthorized", error: "Sign in to continue." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData?.user) {
      return json({ ok: false, code: "unauthorized", error: "Your session is no longer valid. Sign in again." }, 401);
    }

    admin = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false } });
    const { data: roles, error: roleError } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id);
    if (roleError) {
      console.error("restaurant-menu role lookup failed", roleError.message);
      return json({ ok: false, code: "role_check_failed", error: "Could not verify your dashboard access." }, 500);
    }
    if (!(roles ?? []).some((role) => STAFF_ROLES.has(String(role.role)))) {
      return json({ ok: false, code: "forbidden", error: "Restaurant menu management is available to agency staff only." }, 403);
    }

    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const action = asString(body.action) ?? "";

    if (action === "list-restaurants") {
      const [restaurantsResult, connectionsResult] = await Promise.all([
        admin.from("restaurants").select("*").order("name", { ascending: true }),
        admin
          .from("gbp_connections")
          .select("id, client_label, business_name, google_account_id, location_id, google_location_name, google_refresh_token")
          .order("client_label", { ascending: true }),
      ]);
      if (restaurantsResult.error) throw new SiteCallError(500, "database_error", restaurantsResult.error.message);
      if (connectionsResult.error) throw new SiteCallError(500, "database_error", connectionsResult.error.message);

      return json({
        ok: true,
        restaurants: (restaurantsResult.data ?? []).map((row) => mapRestaurant(row as Record<string, unknown>)),
        googleConnections: (connectionsResult.data ?? []).map((row) => {
          const connection = row as Record<string, unknown>;
          return {
            id: String(connection.id),
            clientLabel: String(connection.client_label ?? "Google connection"),
            businessName: asString(connection.business_name),
            googleAccountId: asString(connection.google_account_id),
            locationId: asString(connection.location_id),
            googleLocationName: asString(connection.google_location_name),
            hasRefreshToken: Boolean(asString(connection.google_refresh_token)),
          };
        }),
      });
    }

    if (action === "save-restaurant") {
      const input = (body.restaurant && typeof body.restaurant === "object" ? body.restaurant : {}) as Record<string, unknown>;
      const name = asString(input.name);
      if (!name) throw new SiteCallError(400, "invalid_restaurant", "Give the restaurant a name.");
      if (name.length > 120) throw new SiteCallError(400, "invalid_restaurant", "The restaurant name is too long.");

      const siteUrl = normalizeSiteUrl(input.siteUrl, "The public site address", true);
      const functionsBaseUrl = normalizeFunctionsBaseUrl(input.functionsBaseUrl);
      const menuPageUrlRaw = asString(input.menuPageUrl) ?? `${siteUrl}/menu`;
      const menuPageUrl = normalizeSiteUrl(menuPageUrlRaw, "The menu page address", false);

      const gbpAccountId = asString(input.gbpAccountId);
      const gbpLocationId = asString(input.gbpLocationId);
      if (gbpAccountId && !/^\d+$/.test(gbpAccountId)) {
        throw new SiteCallError(400, "invalid_restaurant", "The Google account ID must contain digits only.");
      }
      if (gbpLocationId && !/^\d+$/.test(gbpLocationId)) {
        throw new SiteCallError(400, "invalid_restaurant", "The Google location ID must contain digits only.");
      }
      const gbpMenuName = asString(input.gbpMenuName) ?? "Menu";
      if (gbpMenuName.length > 80) throw new SiteCallError(400, "invalid_restaurant", "The Google menu name is too long.");

      let googleConnectionId: string | null = asString(input.googleConnectionId);
      let accountId = gbpAccountId;
      let locationId = gbpLocationId;

      if (googleConnectionId) {
        if (!isUuid(googleConnectionId)) {
          throw new SiteCallError(400, "invalid_restaurant", "Choose a valid Google connection.");
        }
        const { data: connection, error: connectionError } = await admin
          .from("gbp_connections")
          .select("id, google_account_id, location_id")
          .eq("id", googleConnectionId)
          .maybeSingle();
        if (connectionError) throw new SiteCallError(500, "database_error", connectionError.message);
        if (!connection) throw new SiteCallError(400, "invalid_restaurant", "That Google connection could not be found.");
        const row = connection as Record<string, unknown>;
        accountId = accountId ?? asString(row.google_account_id);
        locationId = locationId ?? asString(row.location_id);
      } else {
        googleConnectionId = null;
      }

      const fields = {
        name,
        site_url: siteUrl,
        menu_page_url: menuPageUrl,
        functions_base_url: functionsBaseUrl,
        gbp_account_id: accountId,
        gbp_location_id: locationId,
        gbp_menu_name: gbpMenuName,
        google_oauth_connection_id: googleConnectionId,
        updated_at: new Date().toISOString(),
      };

      const existingId = asString(input.id);
      if (existingId) {
        if (!isUuid(existingId)) throw new SiteCallError(400, "invalid_restaurant", "Unknown restaurant.");
        const { data, error } = await admin
          .from("restaurants")
          .update(fields)
          .eq("id", existingId)
          .select("*")
          .maybeSingle();
        if (error) throw new SiteCallError(500, "database_error", error.message);
        if (!data) throw new SiteCallError(404, "restaurant_not_found", "That restaurant connection no longer exists.");
        return json({ ok: true, restaurant: mapRestaurant(data as Record<string, unknown>) });
      }

      const { data, error } = await admin
        .from("restaurants")
        .insert({ ...fields, created_by: userData.user.id })
        .select("*")
        .single();
      if (error) throw new SiteCallError(500, "database_error", error.message);
      return json({ ok: true, restaurant: mapRestaurant(data as Record<string, unknown>) });
    }

    const restaurantId = asString(body.restaurantId);
    if (!isUuid(restaurantId)) throw new SiteCallError(400, "invalid_restaurant", "Choose a restaurant first.");

    const { data: restaurantRow, error: restaurantError } = await admin
      .from("restaurants")
      .select("*")
      .eq("id", restaurantId)
      .maybeSingle();
    if (restaurantError) throw new SiteCallError(500, "database_error", restaurantError.message);
    if (!restaurantRow) throw new SiteCallError(404, "restaurant_not_found", "That restaurant connection no longer exists.");
    const restaurant = restaurantRow as Record<string, unknown>;
    const restaurantResponse = mapRestaurant(restaurant);

    if (action === "load-menu") {
      const [menuPayload, syncPayload] = await Promise.all([
        callSite(restaurant, "menu-admin", { action: "get-menu" }),
        callSite(restaurant, "menu-admin", { action: "get-sync-status" }),
      ]);

      const menu = normalizeMenuPayload(menuPayload);
      const sync = normalizeSyncPayload(syncPayload);

      const cache: Record<string, unknown> = { menu_source_cached: menu.menuSource };
      if (sync.status === "ok" || sync.status === "error") cache.menu_sync_status = sync.status;
      const lastSynced = sync.lastPushedAt && sync.lastPulledAt
        ? (new Date(sync.lastPushedAt) > new Date(sync.lastPulledAt) ? sync.lastPushedAt : sync.lastPulledAt)
        : sync.lastPushedAt ?? sync.lastPulledAt;
      if (lastSynced) cache.menu_last_synced_at = lastSynced;
      if (Object.keys(cache).length > 0) {
        await admin.from("restaurants").update(cache).eq("id", restaurantId);
      }

      return json({
        ok: true,
        restaurant: { ...restaurantResponse, ...{
          menuSourceCached: menu.menuSource,
          menuLastSyncedAt: lastSynced ?? restaurantResponse.menuLastSyncedAt,
          menuSyncStatus: cache.menu_sync_status ?? restaurantResponse.menuSyncStatus,
        } },
        menuSource: menu.menuSource,
        currency: menu.currency,
        gbp: {
          accountId: asString(menu.settings.gbp_account_id ?? menu.settings.gbpAccountId) ?? restaurantResponse.gbpAccountId,
          locationId: asString(menu.settings.gbp_location_id ?? menu.settings.gbpLocationId) ?? restaurantResponse.gbpLocationId,
          menuName: asString(menu.settings.gbp_menu_name ?? menu.settings.gbpMenuName) ?? restaurantResponse.gbpMenuName,
        },
        categories: menu.categories,
        sync,
      });
    }

    if (action === "save-settings") {
      const settings = (body.settings && typeof body.settings === "object" ? body.settings : {}) as Record<string, unknown>;
      const mapped = mapSettingFields(settings);
      if (Object.keys(mapped).length === 0) {
        throw new SiteCallError(400, "invalid_settings", "No menu settings were provided.");
      }

      const settingsResult = await callSite(restaurant, "menu-admin", { action: "update-settings", ...mapped });

      const cache: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (mapped.menu_source === "site" || mapped.menu_source === "google") cache.menu_source_cached = mapped.menu_source;
      if ("gbp_account_id" in mapped) cache.gbp_account_id = mapped.gbp_account_id;
      if ("gbp_location_id" in mapped) cache.gbp_location_id = mapped.gbp_location_id;
      if ("gbp_menu_name" in mapped) cache.gbp_menu_name = mapped.gbp_menu_name;
      await admin.from("restaurants").update(cache).eq("id", restaurantId);

      return json({ ok: true, settings: settingsResult.settings ?? mapped });
    }

    if (action === "save-menu") {
      const rawCategories = Array.isArray(body.categories) ? body.categories : null;
      if (!rawCategories) throw new SiteCallError(400, "invalid_menu", "The menu categories are missing.");
      if (rawCategories.length > 100) throw new SiteCallError(400, "invalid_menu", "A menu can have at most 100 categories.");
      const categories = rawCategories.map((entry) => mapCategoryForSite((entry ?? {}) as Record<string, unknown>));
      const totalItems = categories.reduce((total, category) => total + category.items.length, 0);
      if (totalItems > 2000) throw new SiteCallError(400, "invalid_menu", "A menu can have at most 2000 items.");

      const settings = (body.settings && typeof body.settings === "object" ? body.settings : null) as Record<string, unknown> | null;
      const mappedSettings = settings ? mapSettingFields(settings) : {};
      let savedSettings: unknown = undefined;

      if (Object.keys(mappedSettings).length > 0) {
        const settingsResult = await callSite(restaurant, "menu-admin", { action: "update-settings", ...mappedSettings });
        savedSettings = settingsResult.settings ?? mappedSettings;
      }

      const saved = await callSite(restaurant, "menu-admin", { action: "save-menu", categories });
      const categoryCount = asNumberOrNull(saved.categories) ?? categories.length;
      const itemCount = asNumberOrNull(saved.items) ?? totalItems;

      const cache: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (mappedSettings.menu_source === "site" || mappedSettings.menu_source === "google") cache.menu_source_cached = mappedSettings.menu_source;
      if ("gbp_account_id" in mappedSettings) cache.gbp_account_id = mappedSettings.gbp_account_id;
      if ("gbp_location_id" in mappedSettings) cache.gbp_location_id = mappedSettings.gbp_location_id;
      if ("gbp_menu_name" in mappedSettings) cache.gbp_menu_name = mappedSettings.gbp_menu_name;
      await admin.from("restaurants").update(cache).eq("id", restaurantId);

      return json({ ok: true, categories: categoryCount, items: itemCount, settings: savedSettings });
    }

    if (action === "sync") {
      const syncAction = asString(body.syncAction);
      if (syncAction !== "check" && syncAction !== "push" && syncAction !== "pull") {
        throw new SiteCallError(400, "invalid_sync", "Choose check, push or pull.");
      }
      const force = body.force === true;

      const googleConnectionId = restaurantResponse.googleConnectionId;
      if (!googleConnectionId) {
        throw new SiteCallError(409, "google_not_connected", "Link a Google Business Profile connection to this restaurant first.");
      }

      const { data: connectionRow, error: connectionError } = await admin
        .from("gbp_connections")
        .select("id, google_refresh_token, google_account_id, location_id")
        .eq("id", googleConnectionId)
        .maybeSingle();
      if (connectionError) throw new SiteCallError(500, "database_error", connectionError.message);
      const connection = connectionRow as Record<string, unknown> | null;
      const refreshToken = asString(connection?.google_refresh_token);
      if (!connection || !refreshToken) {
        throw new SiteCallError(409, "google_not_connected", "This Google connection needs to be reconnected before syncing.");
      }

      const accessToken = await mintGoogleAccessToken(refreshToken);
      const accountId = restaurantResponse.gbpAccountId ?? asString(connection.google_account_id);
      const locationId = restaurantResponse.gbpLocationId ?? asString(connection.location_id);

      const sitePayload: Record<string, unknown> = {
        action: syncAction,
        google_access_token: accessToken,
        force,
      };
      if (accountId) sitePayload.account_id = accountId;
      if (locationId) sitePayload.location_id = locationId;
      if (restaurantResponse.gbpMenuName) sitePayload.menu_name = restaurantResponse.gbpMenuName;

      try {
        const result = await callSite(restaurant, "menu-sync", sitePayload);
        const cache: Record<string, unknown> = { menu_sync_status: "ok" };
        if (syncAction !== "check") {
          cache.menu_last_synced_at = asString(result.synced_at) ?? new Date().toISOString();
          if (restaurantResponse.menuSourceCached) cache.menu_source_cached = restaurantResponse.menuSourceCached;
        }
        await admin.from("restaurants").update(cache).eq("id", restaurantId);
        if (syncAction === "check") {
          const canEdit = result.can_have_food_menus ?? result.canHaveFoodMenus;
          if (canEdit !== undefined) result.can_have_food_menus = asBoolean(canEdit, false);
        }
        return json({ ...result, ok: true, action: syncAction });
      } catch (error) {
        await admin.from("restaurants").update({ menu_sync_status: "error" }).eq("id", restaurantId);
        throw error;
      }
    }

    throw new SiteCallError(400, "unknown_action", "Unknown menu action.");
  } catch (error) {
    if (error instanceof SiteCallError) {
      return json(
        {
          ok: false,
          code: error.code,
          error: error.message,
          ...(error.googleStatus ? { googleStatus: error.googleStatus } : {}),
        },
        error.status,
      );
    }
    console.error("restaurant-menu unexpected error", error instanceof Error ? error.message : "unknown");
    return json({ ok: false, code: "internal_error", error: "The menu service could not complete that request." }, 500);
  }
});
