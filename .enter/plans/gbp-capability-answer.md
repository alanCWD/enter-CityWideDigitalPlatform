# Expand the Google Business Profile capabilities answer

## Intended outcome

The About page FAQ answer to "What kinds of content can CityWide Digital manage on my Google Business Profile?" (section 04, "CityWide Digital and Google") currently lists capabilities in one sentence and stops at "products". It will be rewritten so a visitor can see the full set of Google Business Profile integrations we can work with, grouped and easy to scan.

## Scope

- [ ] Update only that single FAQ answer in `src/pages/About.tsx` (section `google`, item starting "What kinds of content can CityWide Digital manage...").
- [ ] Keep the question wording, the accordion behaviour, the page layout and the existing glass theme styling unchanged.
- [ ] Replace the one-sentence answer with a short lead-in plus a scan-friendly list covering every integration the user supplied:
  - [ ] **Location information** — edit your business name, address, phone and hours.
  - [ ] **Photos and video** — upload media and retrieve customer-submitted photos.
  - [ ] **Reviews** — read and reply to reviews, and receive notifications when new ones arrive.
  - [ ] **Posts** — create and update Event, Call to Action and Offer posts.
  - [ ] **Food menus** — retrieve and update menus, including sections, items, prices and photos.
  - [ ] **Services** — retrieve and update service lists.
  - [ ] **Q&A** — retrieve questions and post answers, noting Google is retiring this feature.
- [ ] Preserve the existing closing point that this content is imported into the website and pushed back out when it changes, so one update keeps Google, the site and other channels aligned.
- [ ] Keep accuracy: state that product posts cannot be created through the integration, and that Q&A is being retired, rather than implying unlimited support. The current sentence's blanket "products" claim is corrected by this.
- [ ] The two limitations are presented inside the answer, not as a separate disclaimer block or new page element.

## Explicit exclusions

- No changes to other questions in the same section or to any other FAQ section on the About page.
- No changes to other pages, articles, static HTML guides, routes, metadata or navigation.
- No new claims of features beyond the integration list supplied, and no new UI components, styling or icons.
- No backend, data or integration work; this is a copy change on an existing static page.

## Assumptions (non-blocking)

- A lead-in sentence followed by a definition-style list reads better than one long paragraph in an accordion, and uses styling already available on the page.
- "Posts" is described by post type (Event, Call to Action, Offer) and "products" is only mentioned as a gap, since product posts are not creatable through the integration.

## Done when

- The answer expands inside the existing accordion, lists all seven capability groups with their specifics, is readable on mobile widths (no overflow or cramped layout), and the project lint check passes.
