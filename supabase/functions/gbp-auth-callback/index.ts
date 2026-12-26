import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });

function starRatingToNumber(rating: string | undefined): number {
  const map: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, STAR_RATING_UNSPECIFIED: 0 };
  return map[String(rating)] ?? 0;
}

// v4 address format
function formatAddressV4(addr: Record<string, unknown>): string {
  const lines = (addr.addressLines as string[]) || [];
  const locality = (addr.locality as string) || "";
  const region = (addr.administrativeArea as string) || "";
  const postal = (addr.postalCode as string) || "";
  return [lines.join(" "), locality, region, postal].filter(Boolean).join(", ");
}

async function linkCrmClient(crmClientId: string, connectionId: string): Promise<void> {
  const bunnyBase = (Deno.env.get("BUNNY_DB_URL") ?? "").trim().replace(/\/$/, "").replace(/^libsql:\/\//i, "https://");
  const bunnyToken = Deno.env.get("BUNNY_DB_AUTH_TOKEN");
  if (!bunnyBase || !bunnyToken) { console.warn("BUNNY_DB not configured"); return; }
  await fetch(`${bunnyBase}/v2/pipeline`, {
    method: "POST",
    headers: { "Authorization": `Bearer ${bunnyToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [
        { type: "execute", stmt: { sql: "UPDATE clients SET gbp_connection_id = ?, updated_at = ? WHERE id = ?", args: [{ type: "text", value: connectionId }, { type: "text", value: new Date().toISOString() }, { type: "text", value: crmClientId }] } },
        { type: "close" },
      ],
    }),
  });
}

// ── Generic fetch-with-logging helper ──────────────────────────────────────
async function apiFetch(label: string, url: string, headers: Record<string, string>): Promise<{ status: number; body: unknown; raw: string }> {
  const r = await fetch(url, { headers });
  const raw = await r.text();
  console.log(`[gbp] ${label} HTTP ${r.status}:`, raw.slice(0, 600));
  let body: unknown;
  try { body = JSON.parse(raw); } catch { body = {}; }
  return { status: r.status, body, raw };
}

// ── Google API error extraction ──────────────────────────────────────────
// Returns a formatted "status: message" string when the response is an error
// (error body present or non-2xx HTTP status), otherwise null. Surfacing
// Google's real error — instead of silently treating it as empty data — is
// what lets us diagnose 403 / PERMISSION_DENIED root causes.
function googleApiError(r: { status: number; body: unknown }): string | null {
  const e = (r.body as { error?: { code?: number; message?: string; status?: string } }).error;
  if (e) {
    const code = e.status || e.code || r.status;
    return `${code}: ${e.message || "Google API error"}`;
  }
  if (r.status >= 400) return `HTTP ${r.status}`;
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const reqBody = await req.json();
    const code: string = reqBody.code;
    const state: string = reqBody.state || "";
    const redirectUri: string = reqBody.redirectUri;

    if (!code) return ok({ success: false, error: "no_code" });
    if (!redirectUri) return ok({ success: false, error: "missing redirectUri" });

    let clientLabel = "New Client";
    let linkUserId: string | null = null;
    let crmClientId: string | null = null;
    let requestedLocationId: string | null = null;
    try {
      const parsed = JSON.parse(atob(state));
      clientLabel = parsed.clientLabel || clientLabel;
      linkUserId = parsed.linkUserId || null;
      crmClientId = parsed.crmClientId || null;
      requestedLocationId = parsed.locationId ? String(parsed.locationId).trim() : null;
    } catch { /* use defaults */ }

    const clientId = Deno.env.get("GOOGLE_CLIENT_ID")!;
    const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // ── 1. Token exchange ──────────────────────────────────────────────────
    console.log("[gbp] Token exchange — redirectUri:", redirectUri);
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
    });
    const tokens = await tokenRes.json() as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };
    console.log("[gbp] tokens:", JSON.stringify({ error: tokens.error, hasAccess: !!tokens.access_token, hasRefresh: !!tokens.refresh_token }));

    if (!tokens.access_token) {
      return ok({ success: false, error: `Token error: ${tokens.error_description || tokens.error || "unknown"}` });
    }

    const accessToken = tokens.access_token;
    const refreshToken = tokens.refresh_token || null;
    const tokenExpiry = new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString();
    const h = { Authorization: `Bearer ${accessToken}` };

    // ── 2. Accounts — try v4 first (avoids Account Management API quota), fall back to v1 ──
    type V4Account = { name: string; accountName: string; type?: string };
    let accounts: V4Account[] = [];

    const v4Accts = await apiFetch("v4/accounts", "https://mybusiness.googleapis.com/v4/accounts", h);
    const v4AcctBody = v4Accts.body as { accounts?: V4Account[]; error?: { code?: number; message?: string; status?: string } };

    // Surface a real v4 permission error instead of silently falling through
    // to the v1 Account Management API, which would mask the actual cause.
    if (v4AcctBody.error?.code === 403 || v4Accts.status === 403) {
      const e = v4AcctBody.error;
      return ok({ success: false, error: `Google My Business API permission denied (${e?.status || e?.code || 403}): ${e?.message}. Enable the required Google My Business APIs in Google Cloud Console → APIs & Services, and ensure the project has Business Profile API access granted by Google.` });
    }

    if (!v4AcctBody.error && v4AcctBody.accounts) {
      accounts = v4AcctBody.accounts;
      console.log("[gbp] v4 accounts:", accounts.length);
    } else {
      console.warn("[gbp] v4 accounts failed:", JSON.stringify(v4AcctBody.error));
      // Fallback to v1 Account Management API
      const v1Accts = await apiFetch("v1/accounts", "https://mybusinessaccountmanagement.googleapis.com/v1/accounts", h);
      const v1Body = v1Accts.body as { accounts?: V4Account[]; error?: { code?: number; message?: string; status?: string } };
      if (v1Body.error) {
        const e = v1Body.error;
        if (e.code === 429) {
          return ok({ success: false, error: `Google Business Profile API access not yet granted for this Google Cloud project (quota is 0 QPM). Enabling the API in Cloud Console is not enough — Google requires a manual access request. Do NOT request a "quota increase"; Google's own docs say that won't help at 0 QPM. Instead: 1) confirm the quota shows 0 QPM under Google Cloud Console → APIs & Services → Google My Business Account Management API → Quotas (300 QPM means already approved), 2) if 0, submit the GBP API contact form (support.google.com/business/contact/api_default), choosing "Application for Basic API Access", using an email that's an owner/manager on the GBP, for a listing verified & active 60+ days with a website on the profile, 3) wait for Google's approval email before retrying.` });
        }
        if (e.code === 403) {
          return ok({ success: false, error: `API permission denied: ${e.message}. Enable "Google My Business Account Management API" in Google Cloud Console.` });
        }
        return ok({ success: false, error: `Accounts API error ${e.code}: ${e.message}` });
      }
      accounts = v1Body.accounts || [];
      console.log("[gbp] v1 accounts fallback:", accounts.length);
    }

    // ── 3. Locations ───────────────────────────────────────────────────────
    type GbpLocation = {
      name: string;
      locationName?: string;
      title?: string;
      primaryPhone?: string;
      address?: Record<string, unknown>;
      websiteUrl?: string;
      websiteUri?: string;
      primaryCategory?: { displayName?: string };
      categories?: { primaryCategory?: { displayName?: string } };
      phoneNumbers?: { primaryPhone?: string };
      storefrontAddress?: Record<string, unknown>;
    };
    type NormalizedLocation = { accountName: string; locationName: string; data: GbpLocation };

    const allLocations: NormalizedLocation[] = [];
    const locationErrors: string[] = [];

    const shortLocationName = (name: string): string => {
      const parts = name.split("/");
      const idx = parts.lastIndexOf("locations");
      return idx >= 0 && parts[idx + 1] ? `locations/${parts[idx + 1]}` : name;
    };

    const fetchLocationsV1 = async (accountName: string): Promise<NormalizedLocation[]> => {
      const found: NormalizedLocation[] = [];
      let pageToken = "";
      do {
        const url = new URL(`https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations`);
        url.searchParams.set("readMask", "name,title,phoneNumbers,storefrontAddress,websiteUri,categories");
        url.searchParams.set("pageSize", "100");
        if (pageToken) url.searchParams.set("pageToken", pageToken);
        const r = await apiFetch(`v1/locations(${accountName})`, url.toString(), h);
        const err = googleApiError(r);
        if (err) throw new Error(`v1/locations(${accountName}): ${err}`);
        const d = r.body as { locations?: GbpLocation[]; nextPageToken?: string };
        for (const loc of d.locations || []) {
          found.push({ accountName, locationName: shortLocationName(loc.name), data: loc });
        }
        pageToken = d.nextPageToken || "";
      } while (pageToken);
      return found;
    };

    const fetchLocationsV4 = async (parent: string): Promise<NormalizedLocation[]> => {
      const r = await apiFetch(`v4/locations(${parent})`, `https://mybusiness.googleapis.com/v4/${parent}/locations`, h);
      const err = googleApiError(r);
      if (err) throw new Error(`v4/locations(${parent}): ${err}`);
      const d = r.body as { locations?: GbpLocation[] };
      return (d.locations || []).map((loc) => {
        const parts = loc.name.split("/");
        const accountName = parts.length >= 4 ? `${parts[0]}/${parts[1]}` : parent;
        return { accountName, locationName: shortLocationName(loc.name), data: loc };
      });
    };

    // Prefer the current Business Information API. The legacy v4 endpoint can
    // return 404 for accounts that are valid in v1, and projects approved for
    // Basic API Access may not have the legacy v4 API enabled.
    for (const acct of accounts) {
      try {
        const locs = await fetchLocationsV1(acct.name);
        allLocations.push(...locs);
      } catch (err) {
        locationErrors.push((err as Error).message);
        console.warn("[gbp] v1 locations failed for", acct.name, (err as Error).message);
      }
    }

    // Legacy v4 fallbacks for accounts that only expose the old endpoint.
    if (allLocations.length === 0) {
      for (const acct of accounts) {
        try {
          const locs = await fetchLocationsV4(acct.name);
          allLocations.push(...locs);
        } catch (err) {
          locationErrors.push((err as Error).message);
          console.warn("[gbp] v4 locations failed for", acct.name, (err as Error).message);
        }
      }
    }
    if (allLocations.length === 0) {
      try {
        const locs = await fetchLocationsV4("accounts/-");
        allLocations.push(...locs);
      } catch (err) {
        locationErrors.push((err as Error).message);
        console.warn("[gbp] v4 wildcard locations failed:", (err as Error).message);
      }
    }

    // A location can be returned under more than one Google account. Keep one
    // entry per location ID so the same location is not treated as a duplicate
    // title match.
    const uniqueById = new Map<string, NormalizedLocation>();
    for (const candidate of allLocations) {
      uniqueById.set(candidate.locationName, candidate);
    }
    allLocations.splice(0, allLocations.length, ...uniqueById.values());

    console.log("[gbp] total locations:", allLocations.length);

    if (allLocations.length === 0) {
      return ok({
        success: false,
        error: accounts.length === 0
          ? "This Google account has no Google Business Profile accounts. Sign in with the account that owns or manages the GBP listing."
          : `Found ${accounts.length} account(s) but no locations. ${locationErrors[0] ? `Google said: ${locationErrors[0]}` : "The GBP listing may be unverified or suspended."}`,
      });
    }

    // Select the intended location. Never silently pick the first location
    // when the Google account manages several businesses.
    const normalizeId = (value: string) => value.replace(/^0+/, "");
    const normalizeLabel = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "");
    let selectedLocation: NormalizedLocation | null = null;

    if (requestedLocationId) {
      const wantedId = normalizeId(requestedLocationId);
      selectedLocation = allLocations.find((candidate) => {
        const id = candidate.locationName.split("/").pop() || "";
        return normalizeId(id) === wantedId;
      }) || null;
      if (!selectedLocation) {
        return ok({
          success: false,
          error: `No Google Business Profile location with ID ${requestedLocationId} was found for this Google account.`,
        });
      }
    } else {
      const normalizedLabel = normalizeLabel(clientLabel);
      const exactMatches = allLocations.filter((candidate) => {
        const title = normalizeLabel(String(candidate.data.title || candidate.data.locationName || ""));
        return title === normalizedLabel;
      });

      if (exactMatches.length === 1) {
        // An exact title match wins even when other locations contain the
        // same words as a substring.
        selectedLocation = exactMatches[0];
      } else if (exactMatches.length > 1) {
        const ids = exactMatches.map((candidate) => `${candidate.data.title || "Unnamed location"} (${candidate.locationName.split("/").pop() || ""})`).join(", ");
        return ok({
          success: false,
          error: `More than one Google location is titled "${clientLabel}". Add the Google location ID in the connect dialog to choose one: ${ids}`,
        });
      } else {
        const matches = allLocations.filter((candidate) => {
          const title = normalizeLabel(String(candidate.data.title || candidate.data.locationName || ""));
          return normalizedLabel.length >= 3 && (title.includes(normalizedLabel) || normalizedLabel.includes(title));
        });
        if (matches.length === 1) {
          selectedLocation = matches[0];
        } else if (allLocations.length === 1) {
          selectedLocation = allLocations[0];
        } else {
          const available = allLocations.slice(0, 8).map((candidate) => {
            const title = candidate.data.title || candidate.data.locationName || "Unnamed location";
            const id = candidate.locationName.split("/").pop() || "";
            return `${title} (${id})`;
          }).join(", ");
          return ok({
            success: false,
            error: `This Google account manages ${allLocations.length} locations and none uniquely matched "${clientLabel}". Add the Google location ID in the connect dialog. Available: ${available}`,
          });
        }
      }
    }
    if (!selectedLocation) {
      return ok({ success: false, error: "Could not select a Google Business Profile location." });
    }

    // ── 4. Extract location data (handles both v4 and v1 schemas) ──────────
    const location = selectedLocation;
    const accountNameForLoc = location.accountName;
    const locationShortName = location.locationName;
    const fullLocationName = `${accountNameForLoc}/${locationShortName}`;
    const loc = location.data;

    const businessName = loc.locationName || loc.title || clientLabel;
    const phone = loc.primaryPhone || loc.phoneNumbers?.primaryPhone || null;
    const addrRaw = loc.address || loc.storefrontAddress;
    const address = addrRaw ? formatAddressV4(addrRaw as Record<string, unknown>) : null;
    const website = loc.websiteUrl || loc.websiteUri || null;
    const category = loc.primaryCategory?.displayName || loc.categories?.primaryCategory?.displayName || null;

    console.log("[gbp] location:", fullLocationName, "—", businessName);

    // ── 5. Reviews (best effort) ───────────────────────────────────────────
    let reviews: Array<Record<string, unknown>> = [];
    let avgRating: number | null = null;
    let totalReviewCount = 0;
    try {
      const rvRes = await apiFetch("reviews", `https://mybusiness.googleapis.com/v4/${fullLocationName}/reviews?pageSize=200`, h);
      const rvErr = googleApiError(rvRes);
      if (rvErr) {
        console.warn("[gbp] reviews skipped:", rvErr);
      } else {
        const rvBody = rvRes.body as { reviews?: Array<Record<string, unknown>>; totalReviewCount?: number; averageRating?: number };
        reviews = rvBody.reviews || [];
        totalReviewCount = rvBody.totalReviewCount ?? reviews.length;
        avgRating = rvBody.averageRating ?? (reviews.length > 0
          ? reviews.reduce((s, r) => s + starRatingToNumber(r.starRating as string), 0) / reviews.length
          : null);
      }
    } catch (err) {
      console.warn("[gbp] reviews request failed:", (err as Error).message);
    }

    // ── 6. Upsert gbp_connection ───────────────────────────────────────────
    const { data: existingByLoc } = await supabase.from("gbp_connections").select("id").eq("google_location_name", locationShortName).maybeSingle();
    const { data: existingByLabel } = !existingByLoc
      ? await supabase.from("gbp_connections").select("id").eq("client_label", clientLabel).maybeSingle()
      : { data: null };

    const napPayload = {
      client_label: clientLabel, business_name: businessName, address, phone, website, category,
      rating: avgRating, review_count: totalReviewCount,
      google_access_token: accessToken, google_token_expiry: tokenExpiry,
      // Keep an existing refresh token if Google does not return a new one on reconnect.
      ...(refreshToken ? { google_refresh_token: refreshToken } : {}),
      google_location_name: locationShortName, google_account_name: accountNameForLoc,
      google_account_id: accountNameForLoc.split("/")[1] ?? null,
      location_id: locationShortName.split("/")[1] ?? null,
      last_synced_at: new Date().toISOString(),
    };

    let connectionId: string;
    const matchId = existingByLoc?.id || existingByLabel?.id;
    if (matchId) {
      connectionId = matchId;
      await supabase.from("gbp_connections").update(napPayload).eq("id", connectionId);
    } else {
      const { data: newConn, error: insertErr } = await supabase.from("gbp_connections").insert(napPayload).select("id").single();
      if (insertErr || !newConn) return ok({ success: false, error: `DB insert failed: ${insertErr?.message}` });
      connectionId = newConn.id;
    }
    console.log("[gbp] connectionId:", connectionId);

    // ── 7. Sync reviews ────────────────────────────────────────────────────
    if (reviews.length > 0) {
      const rows = reviews.map((r) => ({
        connection_id: connectionId,
        review_id: (r.reviewId as string) || (r.name as string)?.split("/").pop() || crypto.randomUUID(),
        reviewer_name: ((r.reviewer as Record<string, unknown>)?.displayName as string) || "Anonymous",
        rating: starRatingToNumber(r.starRating as string),
        comment: (r.comment as string) || null,
        reply: ((r.reviewReply as Record<string, unknown>)?.comment as string) || null,
        review_time: (r.createTime as string) || new Date().toISOString(),
      }));
      await supabase.from("gbp_reviews").upsert(rows, { onConflict: "connection_id,review_id" });
    }

    // ── 8. Sync posts (best effort) ────────────────────────────────────────
    let posts: Array<Record<string, unknown>> = [];
    try {
      const ptRes = await apiFetch("posts", `https://mybusiness.googleapis.com/v4/${fullLocationName}/localPosts?pageSize=20`, h);
      const ptErr = googleApiError(ptRes);
      if (ptErr) {
        console.warn("[gbp] posts skipped:", ptErr);
      } else {
        const ptBody = ptRes.body as { localPosts?: Array<Record<string, unknown>> };
        posts = ptBody.localPosts || [];
        if (posts.length > 0) {
          const rows = posts.map((p) => ({
            connection_id: connectionId,
            post_id: (p.name as string)?.split("/").pop() || crypto.randomUUID(),
            summary: (p.summary as string) || null,
            topic_type: (p.topicType as string) || "STANDARD",
            media_url: ((p.media as Array<Record<string, unknown>>)?.[0]?.googleUrl as string) || null,
            post_time: (p.createTime as string) || new Date().toISOString(),
          }));
          await supabase.from("gbp_posts").upsert(rows, { onConflict: "connection_id,post_id" });
        }
      }
    } catch (err) {
      console.warn("[gbp] posts request failed:", (err as Error).message);
    }

    // ── 9. Link CRM + portal ───────────────────────────────────────────────
    if (crmClientId) await linkCrmClient(crmClientId, connectionId);
    if (linkUserId) {
      await supabase.from("portal_users").upsert(
        { user_id: linkUserId, connection_id: connectionId, role: "owner" },
        { onConflict: "user_id,connection_id" },
      );
    }

    return ok({ success: true, connectionId, businessName, crmClientId, linkUserId, reviewCount: reviews.length, postCount: posts.length });
  } catch (err) {
    console.error("[gbp] exception:", err);
    return ok({ success: false, error: (err as Error).message || "Unexpected error" });
  }
});
