# Add "GoDaddy" link to the footer Guides column

## Outcome

The public site footer's **Guides** column ends with a link labeled **GoDaddy** that opens
`https://godaddy-delegate-portal.citywidedigital.ca/` in a new tab.

## Scope

- [ ] In the shared public footer, append one entry to the Guides column after "Products":
      label **GoDaddy**, linking to `https://godaddy-delegate-portal.citywidedigital.ca/`.
- [ ] Style and behavior match the existing external footer links (e.g. "Book a Demo"):
      same text styling, opens in a new tab with `rel="noopener noreferrer"`.
- [ ] The link appears in both footer themes (default and the landing page's capsule theme),
      since they share the same link data.

## Explicit exclusions

- No other footer columns, labels, ordering or copy change.
- No new pages, routes, navigation menus or redirects on this site.
- No change to the legacy Vite footers that are not used by the published site.
- No SEO/metadata, locale dictionary or rendering changes.

## Assumptions

- "Footer" means the site-wide public footer used on all public pages, so the link is added once
  centrally rather than per page.
- Opening the external portal in a new tab is the expected behavior; it is consistent with the
  other external footer link.

## Verification

- Lint passes and the preview renders the footer with **GoDaddy** as the last Guides item.
- Clicking it navigates to the delegate portal URL in a new tab.
