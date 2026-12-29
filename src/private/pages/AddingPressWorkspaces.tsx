import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import PublicLayout from "@/components/layout/PublicLayout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";

const PRESS_WORKSPACE_URL = "https://press.citywidedigital.ca/workspace";
const DASHBOARD_LOGIN_URL = "/portal/login";

const linkClass =
  "font-medium text-primary underline underline-offset-2 transition-colors hover:text-primary/80";

const bulletClass = "flex items-start gap-3 leading-relaxed text-muted-foreground";
const bulletDotClass = "mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary";

export default function AddingPressWorkspaces() {
  return (
    <PublicLayout variant="glass">
      <GlassHero
        kicker="Guide · CityWide Digital Press"
        title="Adding Press workspaces for agency clients"
        lede="Audience: agencies and account managers setting up CityWide Digital Press for client businesses."
      />

      <section className="gp-section">
        <div className="gp-shell">
          <div className="gp-panel gp-article mx-auto max-w-[820px] px-6 py-10 md:px-10 md:py-12">
            <Link
              href="/guides"
              className="mb-10 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground group"
            >
              <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
              Back to Guides
            </Link>

            <p className="gp-kicker">Guide · Updated 29 December 2026</p>

            <div className="mt-8 space-y-10">
              <div className="space-y-4">
                <h2 className="text-2xl font-bold text-foreground">The short answer</h2>
                <p className="leading-relaxed text-muted-foreground">
                  There is no <strong className="text-foreground">New workspace</strong> button inside Press. A Press
                  workspace is created when a client signs in through{" "}
                  <strong className="text-foreground">Continue with CityWide Digital</strong> after the client has been
                  set up in the{" "}
                  <a href={DASHBOARD_LOGIN_URL} className={linkClass}>
                    CityWide Digital dashboard
                  </a>
                  . Press then creates the tenant, brand, newsroom and the user&apos;s membership automatically, using
                  the role sent by the dashboard (normally <code className="font-mono text-[0.9em]">owner</code> for the
                  first client user).
                </p>
                <p className="leading-relaxed text-muted-foreground">
                  Inviting someone from <strong className="text-foreground">Settings &amp; usage</strong> adds a member
                  to the workspace you are already in. It does not create a new workspace.
                </p>
              </div>

              <div className="space-y-4 border-t border-border pt-6">
                <h2 className="text-2xl font-bold text-foreground">Before you start</h2>
                <p className="leading-relaxed text-muted-foreground">
                  For each client workspace, confirm that:
                </p>
                <ul className="space-y-3 pl-1">
                  <li className={bulletClass}>
                    <span className={bulletDotClass} />
                    <span>
                      The client exists in the CityWide Digital dashboard as its own dashboard workspace/tenant.
                    </span>
                  </li>
                  <li className={bulletClass}>
                    <span className={bulletDotClass} />
                    <span>
                      The person signing in is linked to that dashboard workspace with a Press role of{" "}
                      <code className="font-mono text-[0.9em]">owner</code>,{" "}
                      <code className="font-mono text-[0.9em]">editor</code> or{" "}
                      <code className="font-mono text-[0.9em]">author</code>.
                    </span>
                  </li>
                  <li className={bulletClass}>
                    <span className={bulletDotClass} />
                    <span>
                      You have the client user&apos;s email address. Press matches existing Press accounts by email and
                      creates a new account only when none exists.
                    </span>
                  </li>
                  <li className={bulletClass}>
                    <span className={bulletDotClass} />
                    <span>
                      The client has a brand name and, if possible, a business location ready. Press creates a default
                      brand and newsroom on first sign-in.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="space-y-4 border-t border-border pt-6">
                <h2 className="text-2xl font-bold text-foreground">Create a workspace for a client</h2>
                <ol className="space-y-5">
                  <li className="flex gap-4">
                    <span className="mt-1 font-mono text-[0.625rem] tracking-[0.16em] text-[var(--gp-blue)]">01</span>
                    <div>
                      <h3 className="text-base font-normal text-[var(--gp-ink)]">
                        Set up the client in the CityWide Digital dashboard.
                      </h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-[var(--gp-ink-72)]">
                        Create or open the client&apos;s dashboard workspace and make sure the client user is assigned
                        to it with the intended Press role. Use a separate dashboard workspace/tenant for each client
                        that needs its own Press workspace.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-4">
                    <span className="mt-1 font-mono text-[0.625rem] tracking-[0.16em] text-[var(--gp-blue)]">02</span>
                    <div>
                      <h3 className="text-base font-normal text-[var(--gp-ink)]">
                        Have the client user open Press.
                      </h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-[var(--gp-ink-72)]">
                        Send them to{" "}
                        <a
                          href={PRESS_WORKSPACE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={linkClass}
                        >
                          press.citywidedigital.ca/workspace
                        </a>{" "}
                        and choose <strong className="text-[var(--gp-ink)]">Continue with CityWide Digital</strong>.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-4">
                    <span className="mt-1 font-mono text-[0.625rem] tracking-[0.16em] text-[var(--gp-blue)]">03</span>
                    <div>
                      <h3 className="text-base font-normal text-[var(--gp-ink)]">
                        Sign in through the dashboard.
                      </h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-[var(--gp-ink-72)]">
                        The dashboard authenticates the user and returns them to Press with a short-lived token. Press
                        resolves the dashboard tenant, user, role and brand.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-4">
                    <span className="mt-1 font-mono text-[0.625rem] tracking-[0.16em] text-[var(--gp-blue)]">04</span>
                    <div>
                      <h3 className="text-base font-normal text-[var(--gp-ink)]">
                        Press creates or links the workspace.
                      </h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-[var(--gp-ink-72)]">
                        On first sign-in for a new dashboard tenant, Press creates the tenant, brand, newsroom and
                        membership with the dashboard role, then opens the workspace. On later sign-ins, Press links
                        the existing tenant and membership instead of creating duplicates.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-4">
                    <span className="mt-1 font-mono text-[0.625rem] tracking-[0.16em] text-[var(--gp-blue)]">05</span>
                    <div>
                      <h3 className="text-base font-normal text-[var(--gp-ink)]">
                        Check the workspace details.
                      </h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-[var(--gp-ink-72)]">
                        Confirm the brand name, newsroom details and business Location in{" "}
                        <strong className="text-[var(--gp-ink)]">Settings &amp; usage</strong>. A Greater Victoria,
                        Sidney, Courtenay–Comox, Nanaimo or Duncan location can prefill the Contacts tab with the
                        matching local media list.
                      </p>
                    </div>
                  </li>
                </ol>
                <p className="leading-relaxed text-muted-foreground">
                  Repeat these steps for each additional client. Each dashboard workspace/tenant becomes its own Press
                  workspace.
                </p>
              </div>

              <div className="space-y-4 border-t border-border pt-6">
                <h2 className="text-2xl font-bold text-foreground">Add people to an existing workspace</h2>
                <p className="leading-relaxed text-muted-foreground">
                  To add a teammate to a workspace that already exists:
                </p>
                <ol className="space-y-3 pl-1">
                  {[
                    "Open that workspace.",
                    "Go to Settings & usage.",
                    "Send an invitation to the teammate's email address and choose their role.",
                  ].map((step, index) => (
                    <li key={step} className={bulletClass}>
                      <span className="mt-0.5 font-mono text-[0.625rem] tracking-[0.16em] text-[var(--gp-blue)]">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
                <p className="leading-relaxed text-muted-foreground">
                  This adds them to that workspace only. It does not create another workspace, and it does not move
                  them into a different client workspace.
                </p>
              </div>

              <div className="space-y-6 border-t border-border pt-6">
                <h2 className="text-2xl font-bold text-foreground">Common questions</h2>
                <div className="space-y-5">
                  <div>
                    <h3 className="text-lg font-bold text-foreground">Why can&apos;t I see a New workspace button?</h3>
                    <p className="mt-1 leading-relaxed text-muted-foreground">
                      Press does not create workspaces from inside the app. Create the client in the CityWide dashboard
                      and have the client user sign in with{" "}
                      <strong className="text-foreground">Continue with CityWide Digital</strong>.
                    </p>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">
                      The client signed in, but no workspace opened
                    </h3>
                    <p className="mt-1 leading-relaxed text-muted-foreground">
                      Check that the dashboard user is linked to a dashboard workspace/tenant and has a valid Press
                      role. If the dashboard returns no tenant, Press cannot create or open a workspace.
                    </p>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">The workspace shows the wrong client</h3>
                    <p className="mt-1 leading-relaxed text-muted-foreground">
                      Press opens the dashboard-selected tenant stored on the Press user during sign-in. Have the user
                      start the sign-in again from the intended client workspace in the CityWide dashboard.
                    </p>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">
                      Can I invite a new client as a member of my agency workspace?
                    </h3>
                    <p className="mt-1 leading-relaxed text-muted-foreground">
                      That gives them access to the agency workspace; it does not give them a separate client
                      workspace. To create a separate workspace, set the client up in the dashboard and have them
                      sign in there.
                    </p>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">
                      What if the client already has a Press account?
                    </h3>
                    <p className="mt-1 leading-relaxed text-muted-foreground">
                      Press finds the existing account by email and links the dashboard tenant to it. It does not
                      create a second user account for the same email.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
