# CityWide Digital header and footer standard

This is the contract for every header and footer on the CityWide Digital site. Use it when adding a page, replacing a static HTML header or footer, or reviewing page chrome that looks out of date.

The header carries the primary navigation and conversion actions. The footer carries the product line, social profiles and the "Ask about CityWide Digital" discovery links. Missing or differently ordered items are regressions, not stylistic choices.

## Source of truth

| Layer | Canonical file |
| --- | --- |
| Public header (prerendered site) | `src/components/layout/PublicNavbar.tsx` |
| Public footer (prerendered site) | `src/components/layout/PublicFooter.tsx` |
| Signed-in app header | `src/components/layout/Navbar.tsx` |
| Signed-in app footer | `src/components/layout/Footer.tsx` |
| "Ask about CityWide Digital" links and prompt | `src/components/layout/AskAboutCityWide.tsx` |

If the site header or footer changes, update this document and both the public and signed-in implementations in the same change. Do not create a variant header or footer unless it is for a genuinely different product surface, and never with a reduced link set.

## Header (top menu)

Every React page renders the shared `Navbar` through `Layout`. Glass guide pages use the capsule variant, so the static guides must match the capsule treatment: a fixed, translucent dark bar with mono uppercase navigation.

Desktop, at 768px and wider:

| Element | Requirement |
| --- | --- |
| Bar | Fixed to the top, 72px tall, translucent near-black background, hairline bottom border, backdrop blur |
| Logo | `/cwd-logo.png`, 35px tall, links to `/` |
| Navigation | Services, Pricing, About, Crew, Contact — in that order |
| Right actions | Book a demo (external, new tab), Start Trial (`/pricing#start-trial`), Sign in (`/portal/login`) |
| Type | IBM Plex Mono, 10px, 0.2em tracking, uppercase, muted; full-strength on hover or current page |
| Start Trial | Hairline pill, 2px radius, white text, subtle white fill |
| Sign in | Small rounded outline button with login icon |

Mobile, below 768px:

- Show the logo, a Sign in link and a hamburger toggle.
- Hide the desktop navigation and actions.
- The drawer opens below the 72px bar with the same five links in the same order, plus Book a demo and Start Trial.
- The toggle sets `aria-expanded` and `aria-controls`, closes on link selection, Escape and resize to desktop.
- Drawer links are mono uppercase with hairline separators; actions are stacked full width.

Static pages must reproduce this structure with `.site-header`, `.header-inner`, `.nav-desktop`, `.nav-actions`, `.nav-mobile`, `.mobile-nav` and `.nav-toggle`. The old `Services / Pricing / About / Contact / Start free trial` header is obsolete.

Keep the mobile drawer outside the `<header>` element. The header uses `backdrop-filter`, which creates a containing block for fixed-position descendants; nesting the drawer would break its full-height positioning.

Because the header is fixed, the first hero on a static page needs `padding-top: 7.5rem` (mobile) and `10.5rem` (768px and wider), matching `.gp-hero` in the React pages.

## Footer structure

```
footer
├── grid
│   ├── brand column (spans 2 of 5 at ≥1024px)
│   │   ├── logo
│   │   ├── one-line description
│   │   ├── contact rows (location, email, phone)
│   │   └── Ask about CityWide Digital
│   ├── Products (8 links, each with an icon)
│   ├── Company (8 links)
│   └── Guides
└── bottom bar
    ├── copyright
    ├── social profile icons
    └── legal links (static pages only)
```

At widths below 1024px the grid becomes two columns, then one column on mobile. The brand column always comes first.

## Brand column

Exact description:

> Managed digital presence for local businesses. Connect your Google Business Profile to everything — automatically.

Contact rows, in order:

| Row | Value | Icon |
| --- | --- | --- |
| Location | Serving businesses nationwide | Map pin |
| Email | `mailto:alan@citywidedigital.ca` with visible text `alan@citywidedigital.ca` | Mail |
| Phone | `tel:+12508827378` with visible text `250-882-7378` | Phone |

Do not drop the icons or substitute plain text rows. In the React footer they are lucide icons at 14px (`w-3.5 h-3.5`). In static pages they are the `#footer-pin`, `#footer-mail` and `#footer-phone` sprite symbols.

## Ask about CityWide Digital

This is a required part of the footer. It sits under the contact rows in the brand column.

- Heading text: **Ask about CityWide Digital**
- Five assistant links, in this order: ChatGPT, Claude, Gemini, Perplexity, Grok.
- Each link opens a new tab with `target="_blank" rel="noopener noreferrer"`.
- Each link has an accessible label: `Ask {assistant} about CityWide Digital`. Static pages also set the same text as `title`.
- Icons: `/ai/chatgpt.png`, `/ai/claude.png`, `/ai/gemini.png`, `/ai/perplexity.png`, `/ai/grok.png`. Icons are decorative (`alt="" aria-hidden="true"`), 17px, inside a 32px circular bordered button, at 70% opacity and full opacity on hover/focus.
- The prefilled question must match `QUESTION` in `AskAboutCityWide.tsx`. Reuse that prompt rather than writing a shorter one; the static guide pages contain the encoded equivalent and are the reference implementation.

Gemini's app ignores `?q=`, so it is sent through Google AI Mode using `https://www.google.com/search?q=...&udm=50` (escape the ampersand as `&amp;` in HTML).

React should keep using the `AskAboutCityWide` component. Static pages use the `footer-ask` markup and CSS below.

## Products column

Always these eight products, in this order, each with an icon in front of the label and the same colour accents as the site.

| Label | Link | Icon | Accent |
| --- | --- | --- | --- |
| Google Synced Website | `/services#website-builder` | Globe | `#a8d3ff` |
| Listing Sync Pro | `/services#listing-manager` | Map pin | `#8fe1d4` |
| Social Sync Pro | `/services#social-sync` | Share | `#f5b6dc` |
| Business Online Health | `/services#online-health` | Activity | `#b5f3cf` |
| Google Coach | `/services#google-coach` | Graduation cap | `#e1cbff` |
| Inbox Pro | `/services#inbox-pro` | Inbox | `#ffd0ad` |
| Review Engine | `/services#video-reviews` | Video | `#ffc4bc` |
| Creator Campaigns | `/services#creator-campaigns` | Megaphone | `#ffe6a2` |

React classes: `footer-product` equivalent is the `footerLinks` entry with `icon` and `iconClass`. Static pages use `<a class="footer-product">` plus one of the icon classes: `website`, `listing`, `social-product`, `health`, `coach`, `inbox-pro`, `review`, `creator`. The visual size is 16px static / `h-4 w-4` React.

A product link without its icon is a regression.

## Company column

| Label | Link |
| --- | --- |
| About | `/about` |
| Crew | `/crew` |
| Pricing | `/pricing` |
| Contact | `/contact` |
| Tools | `/tools` |
| Help Center | `/about#faq` |
| Newsroom | `/newsroom` (public page; the signed-in app uses a full document link) |
| Partner Program | `/contact` |

Do not put Privacy Policy or Terms of Service in this column. They belong in the bottom bar on static pages.

## Guides column

All current guides, in this order:

| Label | Link |
| --- | --- |
| All guides | `/guides` |
| Google Business Profile | `/guides#google-business-profile` |
| AI Search | `/guides#ai-search` |
| Websites | `/guides#websites` |
| Facebook | `/guides#facebook` |
| Instagram | `/guides#instagram` |
| Products | `/guides#products` |
| Adding Press workspaces | `/guides/adding-press-workspaces` (signed-in app uses a full document link) |

The column links to the topic sections of the `/guides` hub, which lists each article once at its canonical URL. **Adding Press workspaces** is the approved exception: it points directly to the canonical agency guide so it can be reached from app footers. Do not link other individual guides from the footer, and do not link a guide at its `.html` static twin. Every guide must have a row in `docs/guide-canonical-registry.md` before it appears on the hub. The hub section ids above are the link contract: renaming a section requires updating this table, `src/components/layout/Footer.tsx`, `src/components/layout/PublicFooter.tsx` and the static guide footers together.

## Bottom bar

Layout: copyright left, social profiles right. Keep the bar to one line on desktop and let it wrap on mobile.

Copyright: `© {current year} CityWide Digital. All rights reserved.` The year is generated at runtime in both implementations.

Social profiles — these exact accounts, with no generic platform URLs:

| Network | URL | Icon |
| --- | --- | --- |
| Facebook | `https://www.facebook.com/citywidedigital` | Facebook |
| Instagram | `https://www.instagram.com/citywidedigital/` | Instagram |
| LinkedIn | `https://www.linkedin.com/company/citywidedigital/` | LinkedIn |
| X | `https://x.com/citywidedigita1` | X |

Rules:

- Label the network **X**, not Twitter. Use the site's geometric X mark (lucide `X` in React; `#footer-x` sprite in static pages). Do not restore the old Twitter bird.
- Every social link opens in a new tab with `rel="noopener noreferrer"`.
- Accessibility label: `CityWide Digital on {network}`.
- Circle/rounded button, 32px, 14px icon, border and muted icon colour, full-strength icon on hover.
- Static pages may keep **Privacy Policy** and **Terms of Service** links in the bottom bar ahead of the social icons. This is the only intentional difference from the React footer, and it exists so legal pages stay reachable from every static landing page.

## Signed-in app

The signed-in app is a client-rendered surface served under `/app` and at its
existing private path prefixes. It keeps the original `Navbar`/`Footer`
components and the full link set above. The host rewrite that serves the app
at `/dashboard`, `/portal` and the other private paths is documented in
`docs/private-app-routing.md`. The public marketing site is prerendered and
must keep its own `PublicNavbar`/`PublicFooter` in step with the tables above.
