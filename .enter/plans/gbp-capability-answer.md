# New guide: what CityWide manages on your Google Business Profile

## Outcome

Add a standalone guide at `/google-business-profile-content` that sets out every part of a Google Business Profile CityWide works with — location details, photos and video, reviews, posts, menus, services and Q&A. The existing FAQ answer in About > "CityWide Digital and Google" is rewritten first as a short summary that names all of those capabilities and links to the new guide, so the FAQ stays scannable and the detail lives in a page of its own.

## Scope

- [ ] Rewrite the answer to "What kinds of content can CityWide Digital manage on my Google Business Profile?" in `src/pages/About.tsx` as a summary. It keeps the ask, names every capability group in one scannable form (location details, photos and video, reviews and replies, Event/Offer/Call to Action posts, food menus, service lists, Q&A), keeps the point that the content is imported into the website and pushed out when it changes, states the two current limits, and ends with the link "Read the full guide on what CityWide can manage on your Google Business Profile →" pointing to the new guide.
- [ ] The summary link appears inside the expanded accordion answer, styled like the other answer links on the page, and the question text, accordion behaviour and surrounding FAQ content stay unchanged.
- [ ] Publish the guide at `/google-business-profile-content` as a React page using the shared glass guide layout: kicker "Guide · Google Business Profile", a descriptive title, a lede, a "Back to FAQ" link, the article body, a "Reviewed 1 December 2026" note, related-guide links and the standard closing CTA.
- [ ] Publish a crawlable static twin at `public/google-business-profile-content.html` in the same style as the other static guides: full document head (title, description, canonical, robots, Open Graph, Twitter), Article structured data, the standard capsule header and footer, and the same article copy.
- [ ] The article covers each capability explicitly:
  - [ ] Location information — editing business name, address, phone, hours and other location details.
  - [ ] Photos and video — uploading media and retrieving customer-submitted photos.
  - [ ] Reviews — reading and replying to reviews, and notifications when new reviews arrive, plus how that content carries onto the website.
  - [ ] Posts — creating and updating Event, Call to Action and Offer posts.
  - [ ] Food menus — retrieving and updating menus, including sections, items, prices and photos.
  - [ ] Services — retrieving and updating service lists.
  - [ ] Q&A — retrieving questions and posting answers, with Google's planned retirement of the feature stated plainly.
- [ ] The article includes a compact capability table (content type, what can be done, current limit) so the full set is readable at a glance, and a short "what this does not cover" note: product posts cannot be created through the integration, Q&A is being retired, and content still has to exist in Google or be created through the integration before it can flow to the website.
- [ ] The guide is listed under Guides in the site footer — React footer and every static guide footer — with the label "GBP content management" linking to the static page like the others; the new static page marks its own link as current.
- [ ] Existing static guides gain a reciprocal link to the new guide in their "Related guides and services" block where it fits.
- [ ] The route, page metadata (unique title and meta description), `public/sitemap.xml` entry (yearly, priority 0.6, lastmod 2026-12-01), `public/llms.txt` key-pages line, and the static reference list and Guides count in `docs/footer-standard.md` are updated.

## Preserve

- Every existing guide, route, footer link, sitemap entry, metadata record and article stays as it is apart from the added Guides links.
- The shared glass layout and `gp-*` styles, header and footer standard, logo, contact details, pricing and trial wording.
- The current FAQ question set and order on the About page; only this one answer changes.

## Exclusions

- No new Guides hub or index page; the footer's Guides column stays the entry point.
- No images, illustrations, icon sets or design-system changes.
- No claims about capabilities beyond the supplied integration list; in particular the guide does not imply product posts can be created, does not treat Q&A as permanent, and does not promise specific Google search outcomes.
- No backend, database, authentication, analytics, payment or dependency changes, and no changes to dashboard, portal or other product pages.

## Assumptions (non-blocking)

- The guide is framed as the set of Google Business Profile capabilities CityWide works with, using the user-supplied list as the source of truth for detail and limits.
- The FAQ answer links to the app route `/google-business-profile-content`, matching the newest guide links on the page, while footers link to the static twin like the other guides.

## Done when

- Opening the About FAQ answer shows the rewritten summary and a working link to the guide.
- The guide route and its static twin present the same article, with unique title, description and canonical, and the full capability list including the product-post and Q&A limits.
- Footer, sitemap, llms.txt and footer-standard references each contain the new guide once; lint and type checking pass and existing guides still render.
