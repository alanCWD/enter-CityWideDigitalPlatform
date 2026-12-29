# Guide canonical registry

One row per guide, across CityWide's products. The registry exists so two
surfaces cannot publish the same article at two primary addresses.

## Rules

1. Every guide has exactly **one owning URL** — its canonical URL. The owning
   surface publishes the full article there; every other surface links to it.
2. Hubs (including `/guides`) and footer columns **link**, they never carry an
   article body.
3. Before a guide is published anywhere, add a row here. If the article already
   has a row, link to its canonical URL instead of republishing it.
4. A secondary copy is allowed only when duplication cannot be avoided. It must
   declare the canonical URL with an absolute same-host `<link rel="canonical">`
   in its initial HTML, keep the same title, H1 and body, and stay out of
   `sitemap.xml`.
5. `sitemap.xml` lists canonicals only — never a secondary copy.
6. Internal links point at the canonical URL, not at a secondary copy.
7. A canonical URL must resolve to a published page. Recording a canonical that
   only has a static twin is not enough — a twin at `/slug.html` does not make
   `/slug` exist.
8. Prefer a redirect over a canonical when the host can return one.

## Canonical registry

| Article | Owner | Canonical URL | Secondary copy | Status | Last updated |
| --- | --- | --- | --- | --- | --- |
| GBP-synced websites | CityWide main site | https://www.citywidedigital.ca/google-business-profile-website-sync | None — the clean URL is prerendered | Published (prerendered) | 21 Nov 2026 |
| Google Business Profile as your source of truth | CityWide main site | https://www.citywidedigital.ca/gbp-source-of-truth | None — the clean URL is prerendered | Published (prerendered) | 21 Nov 2026 |
| Google Business Profile as your most important local listing | CityWide main site | https://www.citywidedigital.ca/gbp-local-listing | None — the clean URL is prerendered | Published (prerendered) | 21 Nov 2026 |
| Do Google Posts and social media help SEO? | CityWide main site | https://www.citywidedigital.ca/google-posts-and-local-seo | None — the clean URL is prerendered | Published (prerendered) | 25 Nov 2026 |
| AI search for local businesses | CityWide main site | https://www.citywidedigital.ca/ai-search-local-businesses | None — the clean URL is prerendered | Published (prerendered) | 26 Nov 2026 |
| Website best practices for Google | CityWide main site | https://www.citywidedigital.ca/google-website-best-practices | None — the clean URL is prerendered | Published (prerendered) | 26 Nov 2026 |
| What CityWide manages on your Google Business Profile | CityWide main site | https://www.citywidedigital.ca/google-business-profile-content | None — the clean URL is prerendered | Published (prerendered) | 1 Dec 2026 |
| Adding Press workspaces for agency clients | CityWide main site | https://www.citywidedigital.ca/guides/adding-press-workspaces | None — the clean URL is prerendered | Published (prerendered) | 29 Dec 2026 |
| The Instagram Creator Guide (December 2026) | Creator Campaigns app | https://creator-campaigns.citywidedigital.ca/guides/instagram-creator-guide | None | Published on its own hostname; linked from `/guides` (Instagram) | 2 Dec 2026 |

## Shared model and decisions

- The main site owns the `/guides` hub namespace and now prerenders each guide
  at its clean canonical URL. The full article text, title, description,
  canonical and JSON-LD are in the initial HTML, so the separate `.html` twins
  are no longer needed and were retired.
- Guide URLs on the main site stay at their existing top-level slugs. They are
  already indexed, and moving them would break inbound links.
- The Creator Campaigns app is published on its own hostname,
  `creator-campaigns.citywidedigital.ca`, so its guides keep their canonical
  URL there. The main site links to those guides from the `/guides` hub and does
  not republish them. Cross-host URLs stay out of this site's `sitemap.xml`.
- The public marketing site is a Next.js static export. The signed-in app is a
  separate client-rendered surface served at its existing private paths; it is
  never prerendered and is excluded from the sitemap and Markdown twins.

## Verification

Check the clean canonical URL and the sitemap:

```bash
curl -sSL https://www.citywidedigital.ca/google-posts-and-local-seo | grep -o '<link rel="canonical"[^>]*>'
curl -sS https://www.citywidedigital.ca/sitemap.xml | grep -i guides
curl -sS https://www.citywidedigital.ca/robots.txt
```

Expected: the clean URL returns the full article with a self-referencing
canonical in its initial HTML; the sitemap lists clean guide URLs plus `/guides`
and no `.html` path; `robots.txt` references the sitemap and disallows the
signed-in routes.
