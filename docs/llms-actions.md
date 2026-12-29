## Actions for AI agents

OpenAPI 3.1 description: https://www.citywidedigital.ca/openapi.json

One create-only JSON endpoint at https://spb-t4n1w2j9jwhhc7h6.supabase.opentrust.net/functions/v1/agent-actions (POST; the OpenAPI document lists the request and response fields, the public client key used as the Authorization bearer token, and the limits).

- `list_plans` — Starter $197, Growth $397, Pro $597 CAD per month plus GST; 30-day free trial, no setup fee.
- `request_demo` — record a demo request for the business owner; the team replies within one business day. This does not book a calendar slot; a discovery call can also be booked at https://calendly.com/alan-citywidedigital/30min.
- `start_trial` — submit a free-trial intake with the same details as the form at /pricing. Requires the business owner's explicit consent to CityWide having Owner access (management access, not Primary Ownership, revocable at any time) to their Google Business Profile for alan@citywidedigital.ca, and acceptance of the Terms of Service and Privacy Policy. Creates no account and takes no payment or card details.
- `create_checkout_link` — return a Stripe-hosted Checkout URL for a plan, with the 30-day trial and GST applied. Payment happens only when the business owner completes checkout on Stripe; the action never sees card details.

Limits: 5 demo or trial submissions and 20 checkout links per hour per IP. Responses contain only the outcome of the submitted action; the endpoint cannot read customer, CRM or account data.
