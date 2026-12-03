# Guides sharing and canonical URLs — main site

## Outcome

CityWide's guides become one shared layer with one owning URL per article: a public Guides hub at `/guides` that lists and links, internal links that point at the canonical guide URLs, a sitemap containing canonicals only, and a maintained canonical registry. Existing guide URLs, article copy and the crawlable static twins are preserved.

The attached handoff is addressed to the main site, and its section 8 (main-site work items) plus its shared model are what is implemented here. Its section 7 work items are addressed to the Creator Campaigns deployment, not this repository.

## What exists today (verified)

- Seven guides publish at clean routes: `/gbp-source-of-truth`, `/gbp-local-listing`, `/google-posts-and-local-seo`, `/ai-search-local-businesses`, `/google-website-best-practices`, `/google-business-profile-content`, and `/google-business-profile-website-sync`.
- Each has a full-text static twin at `public/<slug>.html` with its own title, description, absolute canonical pointing at the clean URL, Open Graph/Twitter tags and structured data.
- The footer **Guides** column links to the `.html` twins, so internal links currently point at the secondary copy rather than the canonical URL.
- There is no Guides hub, and nothing on this site owns the `/guides` namespace.
- `sitemap.xml` lists the clean URLs only; `robots.txt` already references it; `og:image` already uses a public asset, not the preview host.
- Unknown paths are answered by the app shell with `200`, a host-level soft-404. Unchanged and outside this change.

## Changes

- [ ] Add a public **Guides hub at `/guides`**: the seven guides, one line each with a reviewed date, in the existing glass guide layout. It links to each article and states the publishing rule (one URL per guide); it does not carry article bodies.
- [ ] Register the route and add the hub's title, description, canonical and `og:url`, so the hub is indexable under its own URL.
- [ ] Point the footer **Guides** column at the canonical clean URLs and add an "All guides" entry to the hub. Each article appears once.
- [ ] In the seven static twins, change internal guide links (header, footer, related links) from `/<slug>.html` to the canonical `/<slug>`, and link the hub. Each twin keeps its canonical pointing at its clean URL; article bodies are untouched.
- [ ] Add `/guides` to `sitemap.xml`, keep the seven guide entries as clean canonicals, and confirm no `.html` twin is listed. `robots.txt` stays as is.
- [ ] Add a maintained **canonical registry** at `docs/guide-canonical-registry.md`: one row per guide with article, owner (CityWide main site), canonical URL, secondary copy (the `.html` twin), status and last reviewed. Record the shared rules: one owning URL per article; hubs and footers link and never republish; every product adds a row before publishing; only canonicals go in a sitemap.

## Decisions taken

- Guide URLs stay as they are. They are already indexed and linked, so no move to `/guides/<slug>`.
- The main site owns `/guides` as the hub namespace; the hub links only and never republishes bodies.
- The Instagram Creator Guide is not linked yet: its public address is still undecided in the handoff, and this site cannot verify it. It gets a registry row once its canonical URL is confirmed.
- The registry is a repository document for staff, not a public page.

## Limitations stated honestly

- At a canonical guide URL, the initial HTML is the app shell; the route's title, description, canonical and `og:url` are applied when the app loads. The crawlable full-text initial-HTML copy is the `.html` twin, which declares the clean URL as its canonical — the handoff's sanctioned fallback for unavoidable same-host duplication.
- Shipping each route's head tags inside the initial HTML at its canonical URL needs prerendering/static export of the app, a separate and larger change than this one.
- Host-level 301s and soft-404 handling for unknown paths are outside a static app; unchanged.
- Search Console review of the declared canonicals is a manual follow-up, not something this app can perform.

## Explicit exclusions

- No article copy edits, redesigns of the guides, or new articles.
- No changes to other marketing pages, dashboards, portal, admin, backend, database, integrations or analytics.
- No changes to the Creator Campaigns app, no cross-app redirects, no new hostname.
- No deletion of the static twins and no indexing or `noindex` policy change.

## Verification

- [ ] `/guides` renders and lists each guide exactly once, linking only to clean canonical URLs.
- [ ] No `.html` guide link remains in the footer Guides column or inside the static twins.
- [ ] Each twin's canonical, title and lede match its clean URL, and its body is unchanged.
- [ ] `sitemap.xml` contains `/guides` plus the seven clean guide URLs, with no `.html` paths; `robots.txt` still references the sitemap.
- [ ] The hub's title, description and canonical are applied; lint passes on changed files.
