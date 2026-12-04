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
| GBP-synced websites | CityWide main site | https://www.citywidedigital.ca/google-business-profile-website-sync | `/google-business-profile-website-sync.html` (static twin, canonicalises) | Published | 21 Nov 2026 |
| Google Business Profile as your source of truth | CityWide main site | https://www.citywidedigital.ca/gbp-source-of-truth | `/gbp-source-of-truth.html` (static twin, canonicalises) | Published | 21 Nov 2026 |
| Google Business Profile as your most important local listing | CityWide main site | https://www.citywidedigital.ca/gbp-local-listing | `/gbp-local-listing.html` (static twin, canonicalises) | Published | 21 Nov 2026 |
| Do Google Posts and social media help SEO? | CityWide main site | https://www.citywidedigital.ca/google-posts-and-local-seo | `/google-posts-and-local-seo.html` (static twin, canonicalises) | Published | 25 Nov 2026 |
| AI search for local businesses | CityWide main site | https://www.citywidedigital.ca/ai-search-local-businesses | `/ai-search-local-businesses.html` (static twin, canonicalises) | Published | 26 Nov 2026 |
| Website best practices for Google | CityWide main site | https://www.citywidedigital.ca/google-website-best-practices | `/google-website-best-practices.html` (static twin, canonicalises) | Published | 26 Nov 2026 |
| What CityWide manages on your Google Business Profile | CityWide main site | https://www.citywidedigital.ca/google-business-profile-content | `/google-business-profile-content.html` (static twin, canonicalises) | Published | 1 Dec 2026 |
| The Instagram Creator Guide (December 2026) | Creator Campaigns app | https://creator-campaigns.citywidedigital.ca/guides/instagram-creator-guide | None | Published on its own hostname; linked from `/guides` (Instagram) | 2 Dec 2026 |

## Shared model and decisions

- The main site owns the `/guides` hub namespace. The hub lists each guide with
  a one-line description and links to its canonical URL; it does not republish
  bodies.
- Guide URLs on the main site stay at their existing top-level slugs. They are
  already indexed, and moving them would break inbound links.
- The main site keeps a crawlable static twin for each guide because the app is
  a static single-page deployment: at the canonical URL the initial HTML is the
  app shell, while the twin ships the full article text and declares the
  canonical URL. The twins are therefore secondary copies, not alternatives.
- The Creator Campaigns app is published on its own hostname,
  `creator-campaigns.citywidedigital.ca`, so its guides keep their canonical
  URL there. The main site links to those guides from the `/guides` hub and does
  not republish them; with separate hostnames there is no cross-host canonical
  to set. Cross-host URLs stay out of this site's `sitemap.xml`, which lists
  only `www.citywidedigital.ca` pages.
- Verified 3 December 2026: the Instagram guide URL returns `200` and its body
  renders. Its initial HTML still carries the Creator Campaigns app-level title,
  description and `og:image` (including the preview host), and its own
  `sitemap.xml` lists only the homepage. Those are Creator Campaigns deployment
  items, not links the main site can fix; recheck them before treating the
  article's head tags as canonical.
- Verified 4 December 2026 against the live site and the Creator Campaigns
  handoff (Appendix B): every apex, `http` and `.html` URL resolves in one hop
  to `https://www.citywidedigital.ca` or its clean extensionless path. The seven
  static guides are also served on `dashboard.citywidedigital.ca`; those copies
  declare the matching `www` URL as canonical, so the duplicate is mitigated but
  still served. A host-level 301 from the dashboard copies to `www` is an
  edge/CDN change, not an application change, and remains open. `/guides` and
  the SPA marketing routes carry their title, description and canonical at
  runtime; the initial HTML is the shared app shell until the site is
  prerendered, which is a separate framework change. The decision on 4 December
  2026 was to leave both host- and prerender-level gaps as recorded rather than
  add a JavaScript-only workaround.

## Verification

Check the canonical URL and its twin together:

```bash
curl -sSL https://www.citywidedigital.ca/google-posts-and-local-seo.html | grep -o '<link rel="canonical"[^>]*>'
curl -sS https://www.citywidedigital.ca/sitemap.xml | grep -i guides
curl -sS https://www.citywidedigital.ca/robots.txt
```

Expected: the twin declares the clean URL as canonical; the sitemap lists clean
guide URLs plus `/guides` and no `.html` path; `robots.txt` references the
sitemap. In Search Console, a canonical URL should report the same URL as its
user-declared canonical.
