# Let AI agents act for CityWide customers: demo request, free trial, checkout link

## Intended outcome

An assistant helping a business owner can discover CityWide Digital's offering and carry out three safe actions on the owner's behalf — request a demo, submit a free-trial intake, or get a checkout link for a chosen plan. Each action produces exactly what the matching website form produces today. No action can charge money, create an account or password, read private customer data, or change anything in the dashboard, portal or Google Business Profile.

This gives the site a real, documented action surface so "Agent Readiness" has something to measure beyond `llms.txt`.

## What agents will be able to do

One public HTTPS JSON endpoint, with the plans and actions described in a published OpenAPI document.

- **List plans (read-only).** Returns the three plans (Starter $197, Growth $397, Pro $597 CAD/month, plus GST, 30-day free trial, no setup fee), read from the same definitions the checkout uses so quoted prices cannot drift.
- **Request a demo.** Takes name, business name, email, optional phone and a short note. Saves a lead in the dashboard CRM tagged as coming from an AI agent, emails alan@citywidedigital.ca the same way the contact form does, and returns the Calendly link for booking a call. No appointment is confirmed by the action; the team confirms it.
- **Start a free trial.** Takes the same fields the `/pricing` trial form requires: plan, contact and business details, the Google Business Profile name or link, billing contact and address, and both consents — the owner's authorization for CityWide to have management (not primary) access to the listing for alan@citywidedigital.ca, and acceptance of the terms. Creates the same free-trial client and primary contact in the CRM, with trial dates. Duplicate-safe by billing email, exactly like the form. Nothing is charged, no card is collected, no Stripe customer or subscription is created, and no portal account is made.
- **Get a checkout link.** Takes a plan and an optional billing email and returns a Stripe-hosted Checkout URL for that plan with the 30-day trial and GST already applied. Payment only happens if the owner completes checkout on Stripe's own page; the action never sees card details. Return addresses are fixed to the CityWide site, so the action cannot be used to send anyone to another site.

The endpoint tells the calling agent, in the response and in the OpenAPI descriptions, that the two consent confirmations must reflect the owner's explicit agreement and that the owner should be shown what they are agreeing to.

## How agents find it

- A static **`/openapi.json`** on `www.citywidedigital.ca` describes the endpoint, its request and response shapes, the plans and prices, the limits and what each action does and does not do. It is public, readable without JavaScript and allows cross-origin reads.
- `/llms.txt` gains a short **Actions** section linking that document.
- The endpoint uses the same public client key the website already ships in its browser code, documented as the required credential header; it is a publishable key, not a secret.

## Safety, limits and failure behaviour

- **Create-only, no data reads.** Responses contain only the outcome for that submission; there is no way to look up customers, trials, leads, invoices or anything else.
- **Rate limits per IP:** 5 demo or trial submissions per hour and 20 checkout links per hour, answered with `429` and a retry time when exceeded. A small request log in the project database (row-level security on, no public access) records time, a hashed IP, action and outcome — never the submitted personal details — so limits can be enforced and abuse reviewed.
- **Input handling:** bounded request size (10 KB), strict field validation and length limits matching the forms, known fields only, no HTML accepted in free text.
- **Duplicates:** a second trial submission for the same billing email returns the same success response without creating another client; demo requests for the same email within 24 hours are merged into one lead.
- **Failure:** if the CRM save fails, nothing is reported as submitted; the agent receives an error and the owner email fallback. If the CRM save succeeds but the owner email fails, the lead is kept and the response says the request was recorded.
- **Abuse boundary:** the endpoint exposes only the same three public actions the website already offers; someone calling it directly can do no more than they could by filling in the public forms, and the rate limits and validation are stricter than those forms have today.

## What stays unchanged

- Existing pages, pricing, copy, design and the public contact, trial and checkout forms keep working as they do now; the action layer reuses the same validation and CRM writing so records land identically.
- Dashboard, portal, CRM views, billing, Google and QuickBooks connections are untouched.
- No automatic charges, no subscriptions started by the action, no calendar slot booked without the team, no Google Business Profile changes.
- Structured data and the read layer (`llms.txt` page list, Markdown twins, robots) remain as delivered.

## Explicitly out of scope and limitations

- No MCP server, agent framework manifest or authenticated API for the dashboard/portal.
- No real-time calendar booking — Calendly has no public API access configured for this project, so the action records a request and returns the link; the team confirms.
- Agent-submitted trials still need the business owner to grant Owner access to their Google Business Profile themselves before setup can start; the response says so.
- BuiltWith's scoring is proprietary and cached; this adds a genuine action surface, not a promised score.

## Verification

- Exercise the endpoint: valid demo, valid trial, duplicate trial by billing email, missing or false consent, invalid plan, unknown action, oversized body, wrong method, and enough rapid calls to trigger `429`. Confirm the fields and status codes match the contract.
- Confirm a demo request and a trial appear once each in the dashboard CRM with an AI-agent source tag, and the owner email is sent for the demo; confirm no Stripe session, subscription or customer exists from either.
- Confirm a checkout link opens Stripe showing the correct plan, 30-day trial and GST, and returns to the CityWide site; confirm tampered return addresses are ignored.
- Fetch `/openapi.json` (200, valid OpenAPI 3.1, cross-origin header) and check the Actions section is present in `/llms.txt`.
- Confirm none of the new responses expose customer, CRM or account data.

## Tasks

- [ ] One public action endpoint with plan listing, demo request, free-trial intake and checkout-link actions, reusing the existing forms' validation, CRM records and Stripe setup.
- [ ] Consents, duplicate handling, length limits and fixed checkout return addresses enforced server-side; no card data, account creation or private data access.
- [ ] Per-IP rate limits and an abuse-resistant request log (row-level security on, no public policies, no personal details stored).
- [ ] `/openapi.json` published and cross-origin readable, describing the endpoint, plans, prices, limits and what each action does not do.
- [ ] `/llms.txt` gains an Actions section linking the description.
- [ ] Contract, duplicate, consent, rate-limit and privacy checks pass; CRM records and owner email verified; no Stripe objects created for demo or trial.
