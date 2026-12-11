# Staff handoff sign-in from the CityWide dashboard

## Outcome

A CityWide staff member who signs in to the CityWide dashboard is sent to this site at
`/handoff?token=…`. This site verifies that short-lived token, confirms the email is
allowed, creates the staff account if it does not exist yet, and signs the browser in
with a one-time session token. The person lands at `/dashboard`, already signed in, with
no password created, shown or shared.

The dashboard is a separate deployment; this plan builds the receiving side here and
documents the exact contract the dashboard must follow. It does not modify that app.

## What is preserved

- Existing password sign-in at `/portal/login`, client portal access, CRM permissions and
  every current agency-role account keep working exactly as they do now.
- Existing staff are never downgraded or had their roles replaced.
- The allowlist is private; no client or anonymous visitor can read or change it.
- No public marketing page, navigation or footer changes.

## Scope

- [ ] Add a public, unlisted `/handoff` page that reads the `token` query parameter,
      immediately removes it from the address bar, and shows a clear "Signing you in"
      state while it works.
- [ ] Add a backend endpoint that verifies the handoff token and returns a one-time
      session token. Verification is server-side; the shared secret never reaches the
      browser or the repository.
- [ ] Enforce the token contract: HS256 only, signed with `CWD_HANDOFF_SECRET`; issuer
      `citywidedigital.ca`; audience `cwd-gbp-sync`; a numeric issued-at and expiry; the
      token must expire no more than 180 seconds after issue and must not be older than
      180 seconds; a well-formed email.
- [ ] Add a dedicated staff allowlist in this app. A handoff is accepted only for an
      active allowlisted email, checked at the moment of verification.
- [ ] Provision a missing staff account on first handoff with no password and a
      confirmed email address, then grant the role recorded on the allowlist
      (`agency_staff` by default; `super_admin` only when an admin explicitly chooses it).
      An existing account keeps its current roles and gains the allowlisted one.
- [ ] Exchange the returned one-time token in the browser for a real session, then send
      the person to `/dashboard`. The token is single-use; a second attempt cannot reuse it.
- [ ] Manage the allowlist from the existing **Admin → Users** screen: see who is allowed,
      add an email with a role, and revoke access. Only a signed-in admin can do this.
- [ ] Seed the allowlist from the agency-role accounts that exist today, so current staff
      work immediately.
- [ ] Keep `/handoff` out of search: `noindex`, not in the sitemap, and disallowed in
      `robots.txt`. Do not link it from any public page.

## Failure behavior

- Invalid, expired, wrongly signed, wrong issuer/audience, wrong algorithm or malformed
  token: a single generic "This sign-in link isn't valid or has expired" with a link to
  `/portal/login`. No claim, secret or internal error is echoed.
- Email not on the allowlist: a distinct, honest message that dashboard sign-in is not
  enabled for that email, with the normal sign-in link. No account is created.
- Backend unreachable or the shared secret not yet stored: an honest "sign-in service is
  not available/configured" state, never a fake success screen.
- Provisioning or session-token generation fails: no partial sign-in; the person sees an
  error and the normal sign-in link.
- Revoking an allowlist entry stops future handoffs only. Sessions already created stay
  valid until they expire or the person signs out, and the person's existing account and
  roles are not deleted.

## Permissions and data

- The allowlist stores only: email, the role to grant, active flag, and who added it.
  Row-level security is on; anonymous and normal client access is denied, admins can read,
  and all changes go through the existing admin-only backend.
- Adding an email that already belongs to a client account would give that person agency
  access. The add form warns about this before saving; it is never granted implicitly.
- The handoff endpoint is reachable without a user session, but every request must carry a
  correctly signed token. It uses the service role only internally, never trusts the
  browser for identity, and never logs the token or the secret.
- No new paid service and no additional provider: this uses the project's existing Enter
  Cloud database and backend functions.

## What the dashboard must send

The dashboard redirects to:

```
https://www.citywidedigital.ca/handoff?token=<HS256 JWT>
```

using the value you store here as `CWD_HANDOFF_SECRET`. The token payload is the one in
your brief (`iss`, `aud`, `email`, `iat`, `exp`). The same secret must be set on the
dashboard as its environment variable. For preview testing, the dashboard can point at
this preview's origin instead of the production domain.

## Secret handling

You create the value once (`openssl rand -hex 32`) and paste the same value into this
project's secure secret form; I will set up that storage slot. I never see, generate or
display it, and it is not written to source, a locale file or the client bundle. If the
value is missing, the feature reports itself as not configured instead of failing open.

## Explicit exclusions

- No changes to the CityWide dashboard app, its `/login` or its missing `/dashboard`
  redirect; only the receiving contract is documented here.
- No password setup, invite email or password-reset flow as part of the handoff.
- No self-service signup, no general staff directory, and no change to who currently has
  administrator access.
- No changes to public marketing pages, navigation, footer or existing SEO copy.
- No SSO provider, no OAuth provider and no new third-party integration.

## Assumptions

- `agency_staff` is the correct default for a newly allowlisted staff member; an admin can
  choose `super_admin` for that person explicitly.
- Provisioned accounts have no password, so they sign in through the dashboard handoff
  until they later set a password by reset.
- The allowlist is the only authorization source for handoffs; the dashboard's own staff
  list is not read at runtime.

## Verification

- [ ] The `/handoff` page renders correctly with missing, malformed and expired tokens,
      strips the token from the URL, and never shows a success state without a real
      session.
- [ ] Backend rejection paths are checked directly: no token, malformed token, bad
      signature, wrong issuer/audience, wrong algorithm, over-age token, over-long life,
      bad email, inactive allowlist entry. The verification rules are also exercised with
      a throwaway test key so expiry and claim checks are proven without using the real
      secret.
- [ ] The allowlist migration seeds current agency staff, RLS blocks non-admin access, and
      the Admin → Users controls add, list and revoke correctly.
- [ ] `/handoff` carries `noindex`, is absent from the sitemap and is disallowed in
      `robots.txt`; the project lint/typecheck pass.
- [ ] Honest limit: the full success path needs the dashboard to sign with the same secret.
      I can verify everything on the receiving side and the rejection paths, but the first
      real handoff must be confirmed with the dashboard. In the live preview the
      private-path host rule may not be active, so `/dashboard` can still return 404 there
      even though the handoff itself succeeds; on the published site `/dashboard` is the
      normal signed-in URL.
