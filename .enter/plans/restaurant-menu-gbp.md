# Restaurant menus connected to Google Business Profile

## Outcome

Staff can manage each restaurant's website menu from the dashboard and synchronise it with Google Business Profile (GBP). The public restaurant site remains the source for its own `/menu` page; the dashboard never has to write to Google for the website to be correct.

The work replaces the sample Menu Manager and Google Sync content in the existing **Ordering & Menus** area with real restaurant connections, a real menu editor and sync controls. It adds no public pages and does not change Live Orders, POS or Notifications.

## What staff will do

- [ ] In Ordering & Menus, choose a restaurant or add one with its name, public site URL, menu page URL, site functions address and an optional existing Google connection. The menu page URL defaults to the site's `/menu` path.
- [ ] Open a restaurant and load its current menu, including unpublished categories and unavailable items, plus the last sync result and recent sync history.
- [ ] See clearly whether the menu is **website-managed** or **Google-managed**, and only get actions that are valid for that mode.
- [ ] In website-managed mode, edit categories and items and save the whole menu to the restaurant site. Saving is a full replacement: anything removed in the editor is removed on save, so removing content and saving both ask for confirmation.
- [ ] In Google-managed mode, view the menu read-only and import it from Google. Editing requires switching the restaurant to website-managed first. Switching to Google-managed offers to import straight away; if the import fails, the existing menu is left unchanged and the error is shown with a retry.
- [ ] Check Google eligibility before the first push. If Google does not offer menu editing for that location, say so instead of offering a push that cannot work.
- [ ] Push a website-managed menu to Google, or pull a Google-managed menu from Google. A direction the current mode forbids is available only through an explicit overwrite confirmation that explains which menu will be replaced.
- [ ] See sync results in plain language and a field-level message from the restaurant site when a menu fails validation. Failed validation changes nothing.

## Rules that protect the menus

- The site's own menu is always what its public page shows. Google sync is an additional copy, not a dependency for the website.
- A restaurant can have one menu source at a time. Website-managed allows push; Google-managed allows pull. Overriding that rule is a deliberate, confirmed action, never a side effect.
- Opening the editor only reads. It never overwrites either menu, and Google-managed menus are refreshed by an explicit pull rather than automatically on open or in the background.
- Saving is last-write-wins; two staff editing at once are not merged. After any partially completed action, the editor reloads what the site actually holds before offering a retry, so staff never resubmit against a stale view.
- A failed save, sync or connection check never shows a success state or discards unsaved edits.

## Access and data

- Only agency staff who can already use the signed-in dashboard can see restaurants or change menus. Client portal users do not get access in this release.
- Connection records — site addresses, optional GBP account/location/menu name, the linked Google connection and cached sync details — live in the dashboard. The menu itself stays with the restaurant site and is not duplicated in the dashboard.
- The dashboard is published as static files, so the handoff's three server routes become one authenticated backend function with load, save and sync actions. It checks the signed-in staff member before doing anything, calls the restaurant site, and returns only the result or a safe error.
- The shared dashboard token is a backend secret, matching the handoff's recommended starting point. It is never sent to the browser, put in a URL, returned in an error or written to logs. Per-site tokens are deferred; a restaurant's token is therefore not stored in the dashboard yet.
- Google authorisation reuses the dashboard's existing Google connection flow and refresh tokens. On each sync the backend mints a short-lived access token from the linked connection and passes it only to the restaurant site for that request. It is not stored or shown.
- No new paid service is introduced. Existing Enter Cloud and Google Business Profile quotas apply. The setup page and read-only menu load work without a Google connection; push and pull require one.

## Failure and setup states

- No restaurant configured, missing site address, or missing token: show the setup step and disable sync rather than pretending a connection exists.
- Site unreachable or timed out: keep the editor usable, explain that the site did not respond and allow a retry.
- Token rejected by the site: explain that the dashboard and site tokens differ, without revealing either value.
- Invalid menu: show the site's field message. Source mismatch: explain the current mode and offer the valid action. Missing site setup: point to the site's menu setup.
- Google permission, eligibility or quota problems: explain the issue and next step. A refused Google login sends staff to the existing Google connection page to reconnect.

## Limits and assumptions

- The restaurant site's `menu-admin` and `menu-sync` functions exist as described in the handoff. Their validation remains authoritative; the editor covers the documented category and item fields and shows the site's messages rather than inventing stricter limits.
- Pho Breeze's functions address and matching token are not present in this project. The connection can be added through the setup form once they are known; until then, its live load is unverified.
- Live push, pull and save change real menus, so verification on a live restaurant is limited to read-only loading, eligibility checks and confirming a forbidden direction is refused. Write paths are verified without altering a live menu.

## Delivery order

- [ ] First preview: the real Ordering & Menus workspace with restaurant setup, a truthful not-connected state and the editor layout. No sample menu is presented as real data.
- [ ] Then connect the dashboard storage and backend function, link existing Google connections, and complete the save and sync flows.
- [ ] Before completion, verify staff-only access, that tokens and Google credentials never reach the browser, the source rules and error messages, and the checks required by the project.
