# Tools — free tools page for small businesses

## Outcome

Add a public **Tools** page at `/tools` that introduces CityWide Digital's free tools for small businesses, starting with the Domain DNS Health Checker. The page uses the same dark glass marketing theme as the other inner pages, and a **Tools** link is added to the **Company** column of the footer.

## Scope

- [ ] New public route `/tools` (`Tools` page), reachable only from the footer Company column — no Navbar change.
- [ ] Page hero and content match the other marketing pages (`Layout variant="glass"`, glass hero, panels, typography).
- [ ] One tool card for the **Domain DNS Health Checker**: what it checks (19 checks across delegation, web address, mail routing, sender authentication, CAA, DNSSEC, TTLs and resolver agreement), that it is read-only, needs no account, compares two public resolvers and ranks fixes in plain language.
- [ ] A clear primary action opens the checker at `https://domain-dns-health-checker.citywidedigital.ca/` in a new tab (`target="_blank"`, `rel="noopener noreferrer"`).
- [ ] The page carries real explanatory content of its own — what the check does and how it works — so it is a tools hub, not a page that only forwards visitors elsewhere.
- [ ] Tool listing is structured so additional free tools can be added later without redesign; only the first tool is shown, labelled as the first.
- [ ] SEO: `/tools` gets its own title, description, canonical URL and indexable robots state; it is added to `public/sitemap.xml`.
- [ ] Existing pages, footer links, routes and the checker on its own subdomain are left unchanged.

## Explicit exclusions

- No changes to the DNS checker site or its content.
- No embedded checker, live DNS lookups or data collection inside this app; the page describes and links to the tool only.
- No account, signup, form submission or backend work.
- No Navbar entry and no other page changes.

## Assumptions

- The tool link opens in a new tab because it lives on a separate CityWide subdomain.
- "This is the first" is treated as the start of a list, so the page numbers the tool and keeps room for future entries without promising specific future tools.
- Footer placement: **Tools** added in the Company column after **Contact**.

## Verification

- `/tools` renders with the glass theme and the tool card links correctly to the external checker.
- Footer Company column shows **Tools** and navigates to `/tools`.
- Title, description, canonical tag and sitemap entry for `/tools` are present.
- Project lint/typecheck pass with no regressions to existing routes.
