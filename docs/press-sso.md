# CityWide Digital Dashboard → CityWide Digital Press SSO

Dashboard-side implementation of the Press SSO handoff. The Press app is at
`https://press.citywidedigital.ca`; it starts the flow from its sign-in page.

## Send-back values

```text
DASHBOARD_API_URL=https://spb-t4n1w2j9jwhhc7h6.supabase.opentrust.net/functions/v1/press-auth
DASHBOARD_SIGNIN_URL=https://www.citywidedigital.ca/portal/press
AUTH_SCHEME=Authorization: Bearer
PRESS_CALLBACK_ORIGIN=https://press.citywidedigital.ca
TOKEN_TTL_SECONDS=120
TOKEN_SINGLE_USE=yes
```

The verification endpoint is the same URL as `DASHBOARD_API_URL`:

```http
POST https://spb-t4n1w2j9jwhhc7h6.supabase.opentrust.net/functions/v1/press-auth
Authorization: Bearer <dashboard API key>
Content-Type: application/json

{ "token": "<short-lived-token>" }
```

## Dashboard API key

The key must be a workspace API key with scope `press:auth`. Create it in the
dashboard at **CRM → API Access → New Key**, choose **Press SSO · press:auth**,
and copy the key once. Enter that value in Press as `CWD_DASHBOARD_API_KEY`
through Press's secret flow. Do not put it in source, chat, or documentation.

A request with a missing, revoked, wrong-scope, or unknown key is rejected with
`401`/`403`. Invalid, expired, already-used, or stale tokens are rejected with
`401`.

The dashboard sign-in start URL is `https://www.citywidedigital.ca/portal/press`.
The same app shell is also published at `/portal/press.html` and
`/portal/press/` as fixed fallbacks for hosts where the private-app rewrite is
inactive.

## Sign-in flow

1. Press sends the browser to `https://www.citywidedigital.ca/portal/press`.
2. If the user is not signed in, the dashboard sends them to `/portal/login` and
   returns them to `/portal/press` after sign-in.
3. The dashboard resolves the user's linked client workspaces from
   `client_memberships` and `portal_users`. One link proceeds automatically;
   several show a workspace picker in the dashboard.
4. The `press-auth` function creates a 120-second, single-use token, stores only
   its SHA-256 hash in `press_sso_tokens`, and returns a redirect URL.
5. The browser goes to
   `https://press.citywidedigital.ca/workspace?dashboard_token=<token>`.
6. Press removes the token from the URL, calls its `dashboard-auth` function,
   and that backend posts `{ "token": "<token>" }` to the dashboard API above
   with the API key.
7. The dashboard consumes the token, re-checks the user's current link and role,
   and returns the tenant/user/role/brand contract.

The callback origin is allowlisted by the dashboard. `PRESS_APP_ORIGIN` can
select one allowed origin; `PRESS_ALLOWED_ORIGINS` can extend the comma-separated
allowlist. Both default to `https://press.citywidedigital.ca`.

## Tenant and role mapping

- **Tenant id** is the CRM client id from the dashboard client book.
- **Tenant slug** is the client id when it is already a human-readable slug;
  UUID client ids use the slugified client name (for example, The Finer Details
  becomes `the-finer-details`). Other non-slug ids use the name slug plus a
  short id suffix; if no name is usable, they fall back to `tenant-<suffix>`.
  The stable identifier remains `tenant.id`, so changing a slug does not relink
  the Press tenant. If Press does not refresh an existing tenant's slug when the
  dashboard sends the corrected value, update that tenant's slug in Press.
- **Plan code** is included only when the client plan maps to Press's
  `starter`, `pro`, or `brands` values. Unknown dashboard plans are omitted.
- **Role** is the highest explicit link role:
  - portal `owner` or account `client_admin`/`super_admin`/`admin`/`agency` → `owner`
  - portal `admin`/`manager`/`editor`/`staff`/`agent` or `agency_staff`/`client` → `editor`
  - other explicit links → `author`

A user must be explicitly linked to the client through `client_memberships` or
a `portal_users` link to the client's Google connection. A dashboard account
with no client link gets `403 no_tenant`.

## Response

```json
{
  "tenant": {
    "id": "pho-breeze",
    "name": "Pho Breeze",
    "slug": "pho-breeze",
    "plan_code": "starter"
  },
  "user": {
    "id": "<dashboard-user-uuid>",
    "email": "owner@example.com",
    "name": "Business Owner"
  },
  "role": "owner",
  "brand": {
    "name": "Pho Breeze",
    "slug": "pho-breeze"
  }
}
```

Values above are redacted/example values. Return the contract at the top level
(no `data` wrapper needed).

## Press settings

After a Press SSO key exists, set these on the Press side:

- `site_settings.dashboard_auth_api_url` = `DASHBOARD_API_URL` above
- `site_settings.dashboard_signin_url` = `DASHBOARD_SIGNIN_URL` above
- backend secret `CWD_DASHBOARD_API_KEY` = the copied `press:auth` key

The Press **Continue with CityWide Digital** button stays hidden until both URL
settings are present. A tenant user must have a dashboard password/session and
an explicit client link; no test tenants or users are created by this change.
