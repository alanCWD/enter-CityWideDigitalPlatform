import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_PRESS_ORIGIN,
  allowedPressOrigins,
  buildPressRedirectUrl,
  displayName,
  generatePressToken,
  isTokenShapeValid,
  normalizeEmail,
  planCodeFor,
  resolvePressRole,
  selectPressOrigin,
  sha256Hex,
  tenantSlug,
} from "../../supabase/functions/press-auth/index.ts";

test("Press roles take the highest explicit dashboard role", () => {
  assert.equal(resolvePressRole(["owner"], []), "owner");
  assert.equal(resolvePressRole(["staff"], ["client_admin"]), "owner");
  assert.equal(resolvePressRole([], ["agency_staff"]), "editor");
  assert.equal(resolvePressRole([], ["client_user"]), "author");
  assert.equal(resolvePressRole(["agent"], ["client"]), "editor");
  assert.equal(resolvePressRole([], []), "author");
});

test("Press plan codes only map values Press understands", () => {
  assert.equal(planCodeFor("Starter"), "starter");
  assert.equal(planCodeFor("Pro plan"), "pro");
  assert.equal(planCodeFor("Brands"), "brands");
  assert.equal(planCodeFor("Growth"), null);
  assert.equal(planCodeFor(null), null);
});

test("tenant slugs use human names instead of UUID identifiers", () => {
  assert.equal(tenantSlug("pho-breeze", "Pho Breeze"), "pho-breeze");
  assert.equal(
    tenantSlug("225add16-1111-4111-8111-111111111111", "The Finer Details"),
    "the-finer-details",
  );
  const derived = tenantSlug("Client/123", "The Finer Details");
  assert.match(derived, /^the-finer-details-[a-z0-9]{1,6}$/);
  assert.match(tenantSlug("Client/123", "!!!"), /^tenant-[a-z0-9]{1,6}$/);
  assert.match(
    tenantSlug("225add16-1111-4111-8111-111111111111", "!!!"),
    /^tenant-[a-z0-9]{1,6}$/,
  );
});

test("Press redirects stay on the allowlisted origin", () => {
  assert.deepEqual(allowedPressOrigins(), [DEFAULT_PRESS_ORIGIN]);
  assert.equal(selectPressOrigin(undefined, "https://evil.example"), DEFAULT_PRESS_ORIGIN);
  assert.equal(
    selectPressOrigin("https://press.citywidedigital.ca,https://staging.press.example", "https://staging.press.example"),
    "https://staging.press.example",
  );
  const url = new URL(buildPressRedirectUrl(DEFAULT_PRESS_ORIGIN, "cwd_press_example"));
  assert.equal(url.origin, DEFAULT_PRESS_ORIGIN);
  assert.equal(url.pathname, "/workspace");
  assert.equal(url.searchParams.get("dashboard_token"), "cwd_press_example");
});

test("generated sign-in tokens have the expected shape and hash differently", async () => {
  const token = generatePressToken();
  assert.equal(isTokenShapeValid(token), true);
  assert.equal(isTokenShapeValid("not-a-token"), false);
  assert.equal(isTokenShapeValid(token.slice(0, 10)), false);
  assert.notEqual(await sha256Hex(token), await sha256Hex(`${token}x`));
});

test("user display details normalize safely", () => {
  assert.equal(normalizeEmail(" Owner@Example.com "), "owner@example.com");
  assert.equal(normalizeEmail("not-an-email"), null);
  assert.equal(displayName({ full_name: "  Sample Owner  " }, "owner@example.com"), "Sample Owner");
  assert.equal(displayName({}, "sample.owner@example.com"), "Sample Owner");
});
