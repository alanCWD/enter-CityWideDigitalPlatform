# Prerender the public site, keep the signed-in app

## Outcome

Every public marketing page ships its real content, title, description and canonical URL in the initial HTML at its existing address. The homepage stops being a shared JavaScript shell, so raw-HTML checks (including the SEO Health checker) can read the page, its canonical and its copy. The signed-in dashboard and client portal keep their current URLs, authentication and behaviour, and stay out of search.

## Why this shape

The public pages are static and can be built ahead of time. The signed-in app is not: `/portal/<clientId>`, `/dashboard/crm/clients/<id>` and `/dashboard/crm/content/<companyId>` use private, open-ended IDs. Generating static files for those URLs would export private identifiers, so the app stays a client-rendered surface at its existing addresses. This is the platform's mixed-site path: prerender public content, keep private data in authorised browser workflows.

## Scope

- [ ] Migrate the 19 public routes to the platform's Next.js static export at their existing slashless URLs, with the homepage at `/`: `/`, `/inbox`, `/services`, `/pricing`, `/business-online-health/checkout`, `/about`, `/crew`, `/contact`, `/guides`, `/tools`, the seven guide articles, `/privacy` and `/terms`.
- [ ] Each public page ships its own title, description, canonical URL on `https://www.citywidedigital.ca`, Open Graph/Twitter tags and JSON-LD in the HTML; no runtime head rewriting is required for them.
- [ ] Keep `/business-online-health/checkout` noindex, and keep every signed-in, callback and redirect route noindex and disallowed.
- [ ] Preserve the existing sitemap URLs, robots rules, AI-crawler access and a current `llms.txt`; generate the sitemap from the registered public routes rather than from a hand-maintained file.
- [ ] Keep the seven guide articles at their clean URLs. Their `.html` files remain secondary copies with the same canonicals, outside the sitemap; the canonical registry is updated to record that the clean URLs now carry the full prerendered article.
- [ ] Keep the signed-in app on the existing Vite/React Router build, emitted as a self-contained app under `/app/`, and serve it for its current path prefixes through a host rewrite. Its router, auth, Supabase calls, OAuth callbacks and data access do not change.
- [ ] Remove the public marketing routes from the private app build so the app does not carry duplicate public pages; public links from the app resolve to the prerendered site.
- [ ] Build both surfaces from one published artifact: the public export at the root and the app under `/app/`, with public URLs handled by the static site and private prefixes by the app.
- [ ] Self-host the two families the design uses (Inter and IBM Plex Mono) so neither surface fetches Google Fonts at build or runtime; typography and weights stay the same.
- [ ] Preserve the existing design, copy, imagery, navigation, footer, pricing/trial intake, contact form, external tool links and all Supabase/backend behaviour.

## Hosting prerequisite

The signed-in app keeps its URLs only if the host serves it for those paths. The rewrite must preserve the path and query string and return the app document with a 200 response:

- prefixes `/dashboard/`, `/portal/`, `/admin/`, `/builder/`, `/restaurant/`, `/analytics/`, `/leads/`, `/channels/`, `/auth/`, `/qbo/`
- exact `/gbp` and `/gbp/callback` with its subpaths, without catching `/gbp-source-of-truth` or `/gbp-local-listing`
- exact `/r`
- to `/app/index.html`, while leaving `/app/*` assets alone

Without these rules, direct links to the signed-in app return the public 404. We will not publish until the rules are active; if the host cannot support them, the current published version stays live and the migration is not published. This is a hosting change, not something the application source can apply.

HSTS and Content-Security-Policy are also response headers and are not changed by this migration. Recommended separately: `Strict-Transport-Security: max-age=31536000; includeSubDomains` once every subdomain is HTTPS-only, and a Content-Security-Policy first deployed in report-only mode because the site uses inline scripts, Google-hosted images, the Rob@ intake host and the backend.

## Preserve

- All public URLs, including query strings such as `/pricing?plan=...`, and hash links such as `/services#website-builder`, `/about#faq` and `/pricing#start-trial`.
- The signed-in app's URLs, including `/portal/<clientId>` tabs, `/dashboard/crm/clients/<id>`, `/dashboard/crm/content/<companyId>`, `/r`, `/qbo/callback`, `/auth/linkedin/callback`, `/auth/meta/callback` and `/gbp/callback`.
- Existing authentication, role-based routing, portal redirects, session handling and the OAuth redirect URIs already registered with providers.
- Existing content and data: no new database reads, no schema changes, no changes to Supabase functions, no private records in the exported HTML, Markdown, sitemap or app payloads.
- The existing noindex/disallow decisions for `/business-online-health/checkout`, `/dashboard`, `/portal`, `/admin`, `/builder`, `/gbp`, `/qbo`, `/auth`, `/channels`, `/restaurant`, `/analytics`, `/leads` and `/r`.
- The current design and copy. The homepage's real sections, not the 229-word fallback, become the crawlable content; no marketing rewrite is included.

## Verification

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm seo:verify --strict` pass with no blocker or error.
- Request every public URL from the built site: 200, the expected page-specific body, title, description and canonical in the initial HTML; the sitemap lists the same canonical URLs and no `.html` copy.
- The homepage's raw HTML contains its real content and a self-referencing canonical; the SEO Health checker's canonical and visible-content findings no longer reproduce.
- Check representative signed-in deep links through the host rewrite: login, a portal client tab, a CRM client, a content company, an OAuth callback and `/r`; confirm they load the app, require the same authentication and expose no private data to anonymous requests.
- Check that unknown public paths still return the real 404, and that the `.html` guide twins still resolve or redirect as recorded.
- Confirm no Google Fonts request, no layout or typography change, and that the protected `src/main.tsx` and generated Supabase files are unchanged.
- Record the current published version and source revision before replacing the framework; rollback uses the project's existing version history. Do not publish until every check above is complete.

## Explicit exclusions

- No HSTS or CSP change from application code; both remain host/CDN settings.
- No redesign, new marketing copy, new features or analytics.
- No changes to backend functions, database schema, user data or access rules.
- No private identifiers or records in any exported file.
