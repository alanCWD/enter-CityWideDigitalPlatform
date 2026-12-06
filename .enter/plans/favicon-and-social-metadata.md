# Restore the CityWide favicon and correct head / Open Graph metadata

## Intended outcome

Every CityWide surface — marketing pages, the 404 page, and the signed-in workspace under `/app` and `/portal/login` — shows the official CityWide lockup in the browser tab, Apple home screen and bookmarks, and link previews / structured data describe the real assets. URLs, page copy, rendering strategy and indexing rules stay untouched.

## Why the favicon reverted

- `public/favicon.ico` has been the Enter template glyph (coral square with `</>`) since the initial commit (`f34551b`); it was never replaced.
- Before the Next migration, `index.html` pointed `icon` and `apple-touch-icon` at the official 144×144 CityWide master (`1a09fdc1-9c34-4c.png` in the branding doc).
- Commit `a984a43` (framework migration) moved the head into `src/app/layout.tsx` and declared `icons: { icon: "/favicon.ico", shortcut: "/favicon.ico", apple: "/favicon.png" }`. That swapped the brand icon for the template glyph.
- The live site confirms it: `<link rel="icon" href="/favicon.ico">`, and that URL currently serves the Enter glyph.
- `public/favicon.png` is a 40×40 wordmark crop (`cb008b7`), not the documented 144×144 master. The workspace shells (`private.html` → `/app`, `/portal/login`) declare no icon at all, so they also fall back to `/favicon.ico`.

## Also found in meta / Open Graph

- Every page declares `og:image:width=1200` / `height=630`, but `citywide-og-v4.png` is actually **1392×752**. The image is correct; the declared size is wrong (`seo.config.json` → `default_social_image_size`).
- `theme-color` (`#0A1120`) and `author` existed before the migration and are missing from the Next head.
- Organization JSON-LD uses `logo: https://www.citywidedigital.ca/favicon.ico` — currently the Enter glyph.
- The 404 document emits two `robots` tags and no icon link.
- The OG card artwork itself is the dashboard card ("Client Dashboard" / "Manage your website, reviews & local presence"). I am **not** redrawing brand artwork here: the branding doc forbids new layouts or AI-generated cards. This is flagged for a separate approved marketing card.
- Titles, descriptions, canonicals, `og:title`/`og:url` were spot-checked (home, pricing, services, contact, guides) and are correct and unique. Sitemap, hreflang and robots match production intent.

## Scope

- [ ] Use the official 144×144 transparent CityWide master as the brand favicon. Derive from it a 16/32/48 `.ico` and a 180×180 Apple touch icon (opaque white backing). Serve the declared icons from new `/icons/` paths (fresh URLs, so stale browser/CDN icon caches cannot keep showing the old glyph), and also replace root `/favicon.ico` and `/favicon.png` for implicit requests and older references.
- [ ] Declare the icons once in `src/app/layout.tsx`: 144 PNG with type/size, `.ico` fallback, 180 Apple icon. Restore `theme-color: #0A1120` and `author: CityWide Digital`.
- [ ] Give the 404 (`src/app/global-not-found.tsx`) the same brand icons and a single `robots` directive.
- [ ] Add the same icon links to `private.html` so the built `/app` and `/portal/login` documents inherit them.
- [ ] Correct Open Graph output: `1392×752` in `seo.config.json`, plus `og:image:type=image/png` and `twitter:image:alt` from the shared metadata builder. Point the Organization JSON-LD `logo` at the brand wordmark (`/cwd-logo-960.png`) instead of `/favicon.ico`.
- [ ] Verify in production-mode output that the generated head is correct on public pages and 404, the icon files are present at the right dimensions, `pnpm seo:verify` reports no `meta.*` issues, and `pnpm test` passes. Report that publishing is required before the live domain changes.

## Explicitly unchanged

- All page titles, descriptions and body copy; canonical URLs, hreflang, sitemap, robots rules, indexing policy and AI preferences.
- Routes, static export (SSG public pages, CSR workspace shell), authentication, data access, payments and the design system.
- The existing OG card artwork. Replacing its "Client Dashboard" headline needs a new brand-approved asset.

## Notes

- No new services, costs, permissions or credentials are involved; icons are generated locally from the existing brand master.
- `/favicon.ico` is cached for 4 hours at the edge; the new `/icons/` URLs make the tab update immediately after publish.
