# Search Console cleanup: redirects and robots exclusions

## Intended outcome

Make the two Search Console reports fully explained and tidy: every URL Google lists is either an intentional exclusion or a page CityWide owns at its canonical address, and Google is no longer pointed at redirecting URLs by our own links. No public page stays blocked, and the existing canonical structure is preserved.

## What the live site shows

Verified against production on 3 December 2026:

- `http://citywidedigital.ca/`, `https://citywidedigital.ca/` and `http://www.citywidedigital.ca/` all 301 to `https://www.citywidedigital.ca/`, which returns 200. These are correct protocol/host canonicalisation redirects.
- `https://www.citywidedigital.ca/<guide>.html` returns 308 to the clean `/<guide>` URL, which returns 200 and serves the full static article. The `.html` files are declared secondary copies in `docs/guide-canonical-registry.md`; this behaviour is correct.
- `https://dashboard.citywidedigital.ca/<guide>.html` also 308s to `/<guide>` on the dashboard host, which returns 200. The static guides and the app already declare `https://www.citywidedigital.ca/...` as canonical, so Google is told which host owns them.
- All 17 URLs in `sitemap.xml` return 200 on `https://www.citywidedigital.ca`, and none matches a `Disallow` rule in `robots.txt`.
- The `Blocked by robots.txt` category matches the intentional private prefixes (`/dashboard`, `/portal`, `/admin`, `/builder`, `/gbp`, `/qbo`, `/auth`, `/channels`, `/restaurant`, `/analytics`, `/leads`, `/r`). These are excluded on purpose and are not errors.
- One genuine defect: 6 internal links in the app point at the apex host `https://citywidedigital.ca`, which redirects. They are in `src/pages/About.tsx` (2) and `src/pages/GbpSourceOfTruth.tsx` (4). This is how Google keeps rediscovering the apex URL as a redirect.

## Scope

In scope:

- Point the 6 internal links that use the apex host at `https://www.citywidedigital.ca`.
- Reconfirm that no internal link points at `http://`, the apex host, or a `.html` twin.
- Keep the existing 301/308 redirects, `robots.txt` and sitemap exactly as they are.

Explicitly out of scope:

- Changing the protocol/apex redirects or making those URLs indexable. They must redirect; Google reporting them as "Page with redirect" is the correct end state.
- Host-level isolation of `dashboard.citywidedigital.ca`, which also serves the public marketing pages. A true fix is an edge redirect rule at the CDN/host (Cloudflare), which belongs to hosting configuration rather than the app. The canonical tags already consolidate these duplicates to `www`. A client-side redirect would add a weaker, JavaScript-dependent hop and is not recommended.
- Changing `robots.txt` rules for private areas. Those exclusions are intentional and protect the app, portal and callbacks.
- Adding `.html` paths to the sitemap, or removing the static guide twins from the build.

## Tasks

- [ ] Every internal link that names the CityWide homepage or services uses the canonical host `https://www.citywidedigital.ca`; no internal link targets `http://`, `https://citywidedigital.ca` or a `.html` twin.
- [ ] No redirect, `robots.txt` rule or sitemap entry changes; the 17 canonical sitemap URLs still return 200 and stay crawlable.
- [ ] The canonical guide destinations still serve their full static article HTML, and private areas remain excluded from crawling.

## Expected Search Console result

- The apex/`http` entries and the `.html` twins stay in "Page with redirect" until Google recrawls; that category is a correct exclusion, not an error, and the listed destination is the indexed page.
- New apex discovery from our own links stops after the next crawl.
- "Blocked by robots.txt" continues to list only private application routes.

## Verification

- Search the source for `http://citywidedigital.ca`, `https://citywidedigital.ca` and internal `.html` links: expect zero.
- Re-check the sitemap URLs return 200 and that `robots.txt` allows every public path.
- Project lint/build are run by the delivery pipeline against the final snapshot.

If the `Blocked by robots.txt` list turns out to include a public page (the report's URL list was not included in the request), that page will be unblocked and moved to the canonical host instead of being left excluded.
