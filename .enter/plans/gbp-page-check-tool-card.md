# Add the Google Business Profile Analysis card as the first free tool on /tools

## Outcome

The `/tools` page opens with a fourth free-tool card, **Google Business Profile Analysis**, using the copy from the handoff, and links to the published public Page Check. The existing three tools stay exactly as they are apart from their list numbers.

## Verified before planning

- The published Google Coach origin already serves the tool: `https://google-coach.citywidedigital.ca/page-check` returns HTTP 200 and its bundle contains the Page Check route (40/30/30 public-data scoring, 9-point near-me sample, email confirmation). It is a top-level public route, outside the signed-in Coach layout, so no Coach login is involved.
- The handoff's expected `coach.citywidedigital.ca` origin has no DNS record today, so the card will use the live Google Coach origin that the Services page already uses. The preview URL from the handoff will not be linked from the live site.

## Scope

- [ ] Add **Google Business Profile Analysis** as card `01` (first position) on `/tools`, led by the "Free tool" eyebrow and the line "See your Google page as a customer."
- [ ] Use the handoff summary: a 100-point public-data check of the listing customers actually see — pick the business, confirm an email on the business domain, then get the score and the gaps to fix. State that it is one free check per business each month.
- [ ] Chip labels: 100-point score, Public listing only, Reviews sampled, 9-point local check, Report emailed, Free · no login. Side panel shows the score breakdown — Profile completeness 40, Reviews 30, Near-me visibility 30 — plus public listing data and the 3×3 near-me sample.
- [ ] Primary CTA "Check your business" opens `https://google-coach.citywidedigital.ca/page-check?utm_source=citywidedigital&utm_medium=tools&utm_campaign=free-tool-panel` in a new tab, matching the other cards.
- [ ] Under the card, keep the required line: "A public-data scorecard for the listing customers actually see. Not a ranking guarantee. Not affiliated with Google." No Google logo or Google-branded sign-in treatment.
- [ ] Renumber the existing cards to `02` Domain DNS Health Checker, `03` SEO Health Check, `04` QR Studio; their copy, links and actions are unchanged. The section count becomes "04 tools · Free to use" automatically.
- [ ] Update the page intro, the three "How it works" steps and the privacy note so they cover the profile check accurately: it reads public listing data and emails its report only to the confirmed domain address; nothing on the site or listing is changed.
- [ ] Update the `/tools` metadata to name the profile check: title "Free Tools for Small Businesses — Profile Check, DNS, SEO & QR | CityWide Digital" and a description that leads with the public-data Google Business Profile Analysis. Keep the matching route metadata used by the private app shell consistent.
- [ ] Do not link the preview URL or any 90-day report token from the marketing site.

## Constraints and claims

- Use only: "Public-data check", "Coaching rubric", "See the gaps to fix", "Free tool", "One free check per business each month".
- Avoid: guaranteed ranking, official Google score, Google-approved, "see exactly where you rank everywhere".
- Mobile and desktop layouts keep the existing glass tool-card structure and design tokens; the new card adds no new visual language.

## Exclusions

- No changes to the Google Coach app, its Page Check flow, scoring, email or report links.
- No changes to the other three tools' copy, destinations or behaviour.
- No new login, database tables, backend functions, analytics activation or extra languages.

## Verification

- `/tools` renders four cards in the intended order, with the new card first and all four outbound links intact.
- The new CTA opens the published Page Check page directly with no Coach sign-in.
- The page title and description mention the profile check; existing routes and metadata are otherwise unchanged.
- The project's existing lint, typecheck and SEO checks pass on the final snapshot.
