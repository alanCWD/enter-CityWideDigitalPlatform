// Public action endpoint for AI agents: list plans, request a demo, submit a
// free-trial intake, or create a Stripe Checkout link.
//
// Create-only: nothing in this function reads customer, CRM or account data.
// Demo and trial submissions reuse the website's existing intake functions so
// they land in the CRM exactly like the public forms; checkout reuses the
// existing pricing-checkout function with fixed return URLs.
//
// Body: { action: "list_plans" | "request_demo" | "start_trial" | "create_checkout_link", ... }
// Returns: { ok: true, ... } or { ok: false, error, fields?, retryAfterSeconds? }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

const MAX_BODY_BYTES = 10 * 1024;
const CALENDLY_URL = "https://calendly.com/alan-citywidedigital/30min";
const OWNER_EMAIL = "alan@citywidedigital.ca";
const SITE = "https://www.citywidedigital.ca";

const PLANS = {
  starter: { name: "Starter", pricePerMonth: 197 },
  growth: { name: "Growth", pricePerMonth: 397 },
  pro: { name: "Pro", pricePerMonth: 597 },
} as const;

type PlanKey = keyof typeof PLANS;

type Action = "list_plans" | "request_demo" | "start_trial" | "create_checkout_link" | "unknown";

const KNOWN_ACTIONS: Action[] = ["list_plans", "request_demo", "start_trial", "create_checkout_link"];

// Field allowlists: anything else in the body is rejected.
const FIELDS: Record<Exclude<Action, "unknown">, string[]> = {
  list_plans: [],
  request_demo: ["name", "businessName", "email", "phone", "note"],
  start_trial: [
    "plan",
    "businessName",
    "contactName",
    "email",
    "phone",
    "businessType",
    "website",
    "gbpListing",
    "billingContact",
    "billingEmail",
    "billingAddress1",
    "billingCity",
    "billingRegion",
    "billingPostal",
    "billingCountry",
    "gbpConsent",
    "termsConsent",
  ],
  create_checkout_link: ["plan", "email"],
};

// Per-IP hourly limits, counted per action group.
const LIMITS: Record<string, { actions: Action[]; max: number }> = {
  submissions: { actions: ["request_demo", "start_trial"], max: 5 },
  checkout: { actions: ["create_checkout_link"], max: 20 },
  plans: { actions: ["list_plans"], max: 120 },
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const text = (v: unknown, max = 200): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

async function hashIp(ip: string): Promise<string> {
  const bytes = new TextEncoder().encode(`citywide-agent-actions:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function clientIp(req: Request): string {
  // Use the address the gateway saw, not a value the caller may have supplied:
  // proxies append the observed peer at the end of x-forwarded-for.
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

async function record(action: Action, ipHash: string, outcome: string, status: number) {
  try {
    await db.from("agent_action_requests").insert({ action, ip_hash: ipHash, outcome, status });
  } catch (err) {
    console.error("agent-actions log error:", err);
  }
}

async function overLimit(ipHash: string, group: keyof typeof LIMITS): Promise<boolean> {
  const { actions, max } = LIMITS[group];
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await db
    .from("agent_action_requests")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .in("action", actions)
    .neq("outcome", "rate_limited")
    .gte("created_at", since);
  if (error) throw new Error(error.message);
  return (count ?? 0) >= max;
}

async function callFunction(name: string, body: Record<string, unknown>, auth: string) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({})) as Record<string, unknown>;
  return { status: res.status, data };
}

function plansPayload() {
  return Object.entries(PLANS).map(([key, plan]) => ({
    key,
    name: plan.name,
    pricePerMonthCad: plan.pricePerMonth,
    currency: "CAD",
    tax: "GST (5%) added",
    trialDays: 30,
    setupFeeCad: 0,
  }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return json({ ok: false, error: "Method not allowed. Use POST with a JSON body." }, 405, { Allow: "POST" });
  }

  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return json({ ok: false, error: "Request body is too large (10 KB maximum)." }, 413);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: "Body must be a JSON object." }, 400);
  }

  const rawAction = text(body.action, 40);
  const action: Action = (KNOWN_ACTIONS as string[]).includes(rawAction) ? rawAction as Action : "unknown";

  const auth = req.headers.get("authorization") ?? "";
  if (!auth) return json({ ok: false, error: "Missing authorization header." }, 401);

  const ipHash = await hashIp(clientIp(req));

  if (action === "unknown") {
    await record(action, ipHash, "invalid", 400);
    return json({
      ok: false,
      error: "Unknown action.",
      allowedActions: KNOWN_ACTIONS,
    }, 400);
  }

  // Reject fields outside the action's contract.
  const allowed = new Set(["action", ...FIELDS[action]]);
  const extra = Object.keys(body).filter((key) => !allowed.has(key));
  if (extra.length > 0) {
    await record(action, ipHash, "invalid", 400);
    return json({ ok: false, error: `Unknown field(s): ${extra.slice(0, 5).join(", ")}` }, 400);
  }

  const group = action === "request_demo" || action === "start_trial"
    ? "submissions"
    : action === "create_checkout_link"
    ? "checkout"
    : "plans";

  try {
    if (await overLimit(ipHash, group)) {
      await record(action, ipHash, "rate_limited", 429);
      return json({
        ok: false,
        error: `Rate limit exceeded: ${LIMITS[group].max} ${group === "submissions" ? "demo or trial submissions" : group === "checkout" ? "checkout links" : "plan lookups"} per hour.`,
        retryAfterSeconds: 3600,
      }, 429, { "Retry-After": "3600" });
    }
  } catch (err) {
    console.error("agent-actions rate-limit error:", err);
    try { await record(action, ipHash, "error", 503); } catch { /* ignore */ }
    return json({ ok: false, error: "The action service is temporarily unavailable. Try again shortly." }, 503);
  }

  if (action === "list_plans") {
    await record(action, ipHash, "ok", 200);
    return json({
      ok: true,
      action,
      plans: plansPayload(),
      notes: "Prices are monthly in CAD; GST is added. Every plan includes a 30-day free trial with no card and no setup fee.",
    });
  }

  if (action === "request_demo") {
    const name = text(body.name, 120);
    const businessName = text(body.businessName, 160);
    const email = text(body.email, 160).toLowerCase();
    const phone = text(body.phone, 40);
    const note = text(body.note, 4000);

    const fields: Record<string, string> = {};
    if (!name) fields.name = "Enter your name.";
    if (!businessName) fields.businessName = "Enter your business name.";
    if (!isEmail(email)) fields.email = "Enter a valid email address.";
    if (Object.keys(fields).length > 0) {
      await record(action, ipHash, "invalid", 400);
      return json({ ok: false, error: "Please complete the highlighted fields.", fields }, 400);
    }

    const message = [
      "Demo request submitted by an AI assistant on the business owner's behalf.",
      note ? `\nNote from the owner: ${note}` : "",
      "\nThis is a request for a call, not a confirmed appointment.",
    ].join("\n");

    try {
      const upstream = await callFunction("contact-intake", {
        name,
        business: businessName,
        email,
        phone,
        type: "Demo request",
        message,
        source: "ai_agent",
      }, auth);

      if (upstream.status >= 500 && upstream.data.saved === true) {
        await record(action, ipHash, "ok", 200);
        return json({
          ok: true,
          action,
          recorded: true,
          notified: false,
          calendlyUrl: CALENDLY_URL,
          message: `The demo request was saved, but the email notification did not send. Please also contact ${OWNER_EMAIL} to be sure.`,
        });
      }
      if (upstream.status >= 400) {
        const status = upstream.status >= 500 ? 502 : 400;
        await record(action, ipHash, upstream.status >= 500 ? "error" : "invalid", status);
        return json({
          ok: false,
          error: text(upstream.data.error, 300) || "The demo request could not be saved. Please try again.",
          fields: upstream.data.fields,
        }, status);
      }
    } catch (err) {
      console.error("agent-actions demo error:", err);
      await record(action, ipHash, "error", 502);
      return json({ ok: false, error: `Could not record the demo request. Please email ${OWNER_EMAIL}.` }, 502);
    }

    await record(action, ipHash, "ok", 200);
    return json({
      ok: true,
      action,
      recorded: true,
      notified: true,
      calendlyUrl: CALENDLY_URL,
      message: "Demo request recorded. The CityWide team will reply within one business day. You can also book a 20-minute discovery call with the calendlyUrl.",
    });
  }

  if (action === "start_trial") {
    const fields: Record<string, string> = {};
    if (body.gbpConsent !== true) {
      fields.gbpConsent = "The business owner must explicitly authorize CityWide to have Owner access to their Google Business Profile; send gbpConsent: true only after they agree.";
    }
    if (body.termsConsent !== true) {
      fields.termsConsent = "The business owner must accept the Terms of Service and Privacy Policy; send termsConsent: true only after they agree.";
    }
    if (Object.keys(fields).length > 0) {
      await record(action, ipHash, "invalid", 400);
      return json({ ok: false, error: "Required consents are missing.", fields }, 400);
    }

    const payload = Object.fromEntries(FIELDS.start_trial.map((key) => [key, body[key]]));
    try {
      const upstream = await callFunction("trial-intake", payload, auth);
      if (upstream.status >= 400) {
        const status = upstream.status >= 500 ? 502 : 400;
        await record(action, ipHash, upstream.status >= 500 ? "error" : "invalid", status);
        return json({
          ok: false,
          error: text(upstream.data.error, 300) || "The trial request could not be saved. Please try again.",
          fields: upstream.data.fields,
        }, status);
      }
      await record(action, ipHash, "ok", 200);
      return json({
        ok: true,
        action,
        recorded: true,
        existing: upstream.data.existing === true,
        trialEndsAt: upstream.data.trialEndsAt ?? null,
        nextSteps: [
          `The business owner must grant Owner access (management access, not Primary Ownership) to ${OWNER_EMAIL} in the Google Business Profile's Users settings.`,
          "The CityWide team will contact the business within one business day to begin setup.",
          "Nothing is charged during the 30-day trial; no card was collected and no payment method is on file.",
        ],
      });
    } catch (err) {
      console.error("agent-actions trial error:", err);
      await record(action, ipHash, "error", 502);
      return json({ ok: false, error: `Could not record the trial request. Please email ${OWNER_EMAIL}.` }, 502);
    }
  }

  // create_checkout_link
  const plan = text(body.plan, 20).toLowerCase();
  const email = text(body.email, 160).toLowerCase();
  const fields: Record<string, string> = {};
  if (!(plan in PLANS)) fields.plan = "Must be one of: starter, growth, pro.";
  if (email && !isEmail(email)) fields.email = "Enter a valid email address, or omit it.";
  if (Object.keys(fields).length > 0) {
    await record(action, ipHash, "invalid", 400);
    return json({ ok: false, error: "Please correct the highlighted fields.", fields }, 400);
  }

  const checkoutBody: Record<string, unknown> = {
    plan,
    success_url: `${SITE}/pricing?checkout=success`,
    cancel_url: `${SITE}/pricing?checkout=cancelled`,
  };
  if (email) checkoutBody.email = email;

  try {
    const upstream = await callFunction("pricing-checkout", checkoutBody, auth);
    const url = text(upstream.data.url, 1000);
    if (upstream.status >= 400 || !url) {
      const status = upstream.status >= 500 ? 502 : 400;
      await record(action, ipHash, upstream.status >= 500 ? "error" : "invalid", status);
      return json({
        ok: false,
        error: text(upstream.data.error, 300) || "Could not create a checkout link. Please try again later.",
      }, status);
    }
    await record(action, ipHash, "ok", 200);
    return json({
      ok: true,
      action,
      plan,
      checkoutUrl: url,
      message: "Open checkoutUrl to complete the subscription on Stripe. The plan includes a 30-day free trial; GST is added. No payment is taken until the business owner completes checkout, and card details are entered only on Stripe's page.",
    });
  } catch (err) {
    console.error("agent-actions checkout error:", err);
    await record(action, ipHash, "error", 502);
    return json({ ok: false, error: "Could not create a checkout link. Please try again later." }, 502);
  }
});
