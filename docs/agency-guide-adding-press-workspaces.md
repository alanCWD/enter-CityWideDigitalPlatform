# Adding Press workspaces for agency clients

Location: signed-in dashboard, **Help Guides** → **Adding Press workspaces** (`/dashboard/help`, guide at `/dashboard/help/adding-press-workspaces`), visible to agency accounts only. Not published on the public site, in `/guides` or in footers until Press is fully tested.

**Audience:** agencies and account managers setting up CityWide Digital Press for client businesses.

## The short answer

There is no **New workspace** button inside Press. A Press workspace is created when a client signs in through **Continue with CityWide Digital** after the client has been set up in the CityWide Digital dashboard. Press then creates the tenant, brand, newsroom and the user's membership automatically, using the role sent by the dashboard (normally `owner` for the first client user).

Inviting someone from **Settings & usage** adds a member to the workspace you are already in. It does not create a new workspace.

## Before you start

For each client workspace, confirm that:

- The client exists in the CityWide Digital dashboard as its own dashboard workspace/tenant.
- The person signing in is linked to that dashboard workspace with a Press role of `owner`, `editor` or `author`.
- You have the client user's email address. Press matches existing Press accounts by email and creates a new account only when none exists.
- The client has a brand name and, if possible, a business location ready. Press creates a default brand and newsroom on first sign-in.

## Create a workspace for a client

1. **Set up the client in the CityWide Digital dashboard.**  
   Create or open the client's dashboard workspace and make sure the client user is assigned to it with the intended Press role. Use a separate dashboard workspace/tenant for each client that needs its own Press workspace.

2. **Have the client user open Press.**  
   Send them to `https://press.citywidedigital.ca/workspace` and choose **Continue with CityWide Digital**.

3. **Sign in through the dashboard.**  
   The dashboard authenticates the user and returns them to Press with a short-lived token. Press resolves the dashboard tenant, user, role and brand.

4. **Press creates or links the workspace.**  
   On first sign-in for a new dashboard tenant, Press creates the tenant, brand, newsroom and membership with the dashboard role, then opens the workspace. On later sign-ins, Press links the existing tenant and membership instead of creating duplicates.

5. **Check the workspace details.**  
   Confirm the brand name, newsroom details and business Location in **Settings & usage**. A Greater Victoria, Sidney, Courtenay–Comox, Nanaimo or Duncan location can prefill the Contacts tab with the matching local media list.

Repeat these steps for each additional client. Each dashboard workspace/tenant becomes its own Press workspace.

## Add people to an existing workspace

To add a teammate to a workspace that already exists:

1. Open that workspace.
2. Go to **Settings & usage**.
3. Send an invitation to the teammate's email address and choose their role.

This adds them to that workspace only. It does not create another workspace, and it does not move them into a different client workspace.

## Common questions

### Why can't I see a New workspace button?

Press does not create workspaces from inside the app. Create the client in the CityWide dashboard and have the client user sign in with **Continue with CityWide Digital**.

### The client signed in, but no workspace opened

Check that the dashboard user is linked to a dashboard workspace/tenant and has a valid Press role. If the dashboard returns no tenant, Press cannot create or open a workspace.

### The workspace shows the wrong client

Press opens the dashboard-selected tenant stored on the Press user during sign-in. Have the user start the sign-in again from the intended client workspace in the CityWide dashboard.

### Can I invite a new client as a member of my agency workspace?

That gives them access to the agency workspace; it does not give them a separate client workspace. To create a separate workspace, set the client up in the dashboard and have them sign in there.

### What if the client already has a Press account?

Press finds the existing account by email and links the dashboard tenant to it. It does not create a second user account for the same email.
