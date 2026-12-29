import { Link } from "react-router-dom";
import { ArrowLeft, BookOpen, ExternalLink } from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { TopBar } from "@/components/dashboard/TopBar";

const PRESS_URL = "https://press.citywidedigital.ca/";
const PRESS_WORKSPACE_URL = "https://press.citywidedigital.ca/workspace";

const linkClass =
  "font-medium text-primary underline underline-offset-2 transition-colors hover:text-primary/80";

const bulletClass = "flex items-start gap-3 leading-relaxed text-muted-foreground";
const bulletDotClass = "mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary";
const codeClass = "rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground";
const h2Class = "text-lg font-bold text-foreground";
const h3Class = "text-sm font-bold text-foreground";
const bodyClass = "leading-relaxed text-muted-foreground";

/**
 * Agency-only help guide for setting up CityWide Digital Press workspaces for
 * client businesses. Lives inside the signed-in dashboard (Help → Adding Press
 * workspaces) and is not published on the public site or in footers until
 * Press is fully tested.
 */
export function PressHelp() {
  return (
    <DashboardLayout>
      <TopBar
        title="Adding Press workspaces"
        subtitle="Agency guide · CityWide Digital Press"
      />

      <div className="px-6 py-6">
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/dashboard/help"
              className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground group"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
              Back to Help Guides
            </Link>
            <a
              href={PRESS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Open Press
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10">
                <BookOpen className="h-4 w-4 text-primary" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Agency guide
                </p>
                <h2 className="mt-1 text-base font-bold text-foreground">
                  Adding Press workspaces for agency clients
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Audience: agencies and account managers setting up CityWide Digital Press for client
                  businesses. Updated 29 December 2026.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 space-y-8 md:p-6">
            <section className="space-y-3">
              <h2 className={h2Class}>The short answer</h2>
              <p className={bodyClass}>
                There is no <strong className="text-foreground">New workspace</strong> button inside Press. A
                Press workspace is created when a client signs in through{" "}
                <strong className="text-foreground">Continue with CityWide Digital</strong> after the client
                has been set up in the{" "}
                <Link to="/dashboard" className={linkClass}>
                  CityWide Digital dashboard
                </Link>
                . Press then creates the tenant, brand, newsroom and the user&apos;s membership
                automatically, using the role sent by the dashboard (normally{" "}
                <code className={codeClass}>owner</code> for the first client user).
              </p>
              <p className={bodyClass}>
                Inviting someone from <strong className="text-foreground">Settings &amp; usage</strong> adds a
                member to the workspace you are already in. It does not create a new workspace.
              </p>
            </section>

            <section className="space-y-3 border-t border-border pt-6">
              <h2 className={h2Class}>Before you start</h2>
              <p className={bodyClass}>For each client workspace, confirm that:</p>
              <ul className="space-y-3 pl-1">
                <li className={bulletClass}>
                  <span className={bulletDotClass} />
                  <span>
                    The client exists in the CityWide Digital dashboard as its own dashboard
                    workspace/tenant.
                  </span>
                </li>
                <li className={bulletClass}>
                  <span className={bulletDotClass} />
                  <span>
                    The person signing in is linked to that dashboard workspace with a Press role of{" "}
                    <code className={codeClass}>owner</code>, <code className={codeClass}>editor</code> or{" "}
                    <code className={codeClass}>author</code>.
                  </span>
                </li>
                <li className={bulletClass}>
                  <span className={bulletDotClass} />
                  <span>
                    You have the client user&apos;s email address. Press matches existing Press accounts by
                    email and creates a new account only when none exists.
                  </span>
                </li>
                <li className={bulletClass}>
                  <span className={bulletDotClass} />
                  <span>
                    The client has a brand name and, if possible, a business location ready. Press creates a
                    default brand and newsroom on first sign-in.
                  </span>
                </li>
              </ul>
            </section>

            <section className="space-y-4 border-t border-border pt-6">
              <h2 className={h2Class}>Create a workspace for a client</h2>
              <ol className="space-y-5">
                <li className="flex gap-4">
                  <span className="mt-0.5 font-mono text-[0.625rem] tracking-[0.16em] text-primary">01</span>
                  <div>
                    <h3 className={h3Class}>Set up the client in the CityWide Digital dashboard.</h3>
                    <p className={`mt-1 text-sm ${bodyClass}`}>
                      Create or open the client&apos;s dashboard workspace and make sure the client user is
                      assigned to it with the intended Press role. Use a separate dashboard
                      workspace/tenant for each client that needs its own Press workspace.
                    </p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <span className="mt-0.5 font-mono text-[0.625rem] tracking-[0.16em] text-primary">02</span>
                  <div>
                    <h3 className={h3Class}>Have the client user open Press.</h3>
                    <p className={`mt-1 text-sm ${bodyClass}`}>
                      Send them to{" "}
                      <a
                        href={PRESS_WORKSPACE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={linkClass}
                      >
                        press.citywidedigital.ca/workspace
                      </a>{" "}
                      and choose <strong className="text-foreground">Continue with CityWide Digital</strong>.
                    </p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <span className="mt-0.5 font-mono text-[0.625rem] tracking-[0.16em] text-primary">03</span>
                  <div>
                    <h3 className={h3Class}>Sign in through the dashboard.</h3>
                    <p className={`mt-1 text-sm ${bodyClass}`}>
                      The dashboard authenticates the user and returns them to Press with a short-lived
                      token. Press resolves the dashboard tenant, user, role and brand.
                    </p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <span className="mt-0.5 font-mono text-[0.625rem] tracking-[0.16em] text-primary">04</span>
                  <div>
                    <h3 className={h3Class}>Press creates or links the workspace.</h3>
                    <p className={`mt-1 text-sm ${bodyClass}`}>
                      On first sign-in for a new dashboard tenant, Press creates the tenant, brand,
                      newsroom and membership with the dashboard role, then opens the workspace. On later
                      sign-ins, Press links the existing tenant and membership instead of creating
                      duplicates.
                    </p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <span className="mt-0.5 font-mono text-[0.625rem] tracking-[0.16em] text-primary">05</span>
                  <div>
                    <h3 className={h3Class}>Check the workspace details.</h3>
                    <p className={`mt-1 text-sm ${bodyClass}`}>
                      Confirm the brand name, newsroom details and business Location in{" "}
                      <strong className="text-foreground">Settings &amp; usage</strong>. A Greater Victoria,
                      Sidney, Courtenay–Comox, Nanaimo or Duncan location can prefill the Contacts tab with
                      the matching local media list.
                    </p>
                  </div>
                </li>
              </ol>
              <p className={bodyClass}>
                Repeat these steps for each additional client. Each dashboard workspace/tenant becomes its
                own Press workspace.
              </p>
            </section>

            <section className="space-y-3 border-t border-border pt-6">
              <h2 className={h2Class}>Add people to an existing workspace</h2>
              <p className={bodyClass}>To add a teammate to a workspace that already exists:</p>
              <ol className="space-y-3 pl-1">
                {[
                  "Open that workspace.",
                  "Go to Settings & usage.",
                  "Send an invitation to the teammate's email address and choose their role.",
                ].map((step, index) => (
                  <li key={step} className={bulletClass}>
                    <span className="mt-0.5 font-mono text-[0.625rem] tracking-[0.16em] text-primary">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <p className={bodyClass}>
                This adds them to that workspace only. It does not create another workspace, and it does not
                move them into a different client workspace.
              </p>
            </section>

            <section className="space-y-5 border-t border-border pt-6">
              <h2 className={h2Class}>Common questions</h2>
              <div className="space-y-5">
                <div>
                  <h3 className={h3Class}>Why can&apos;t I see a New workspace button?</h3>
                  <p className={`mt-1 text-sm ${bodyClass}`}>
                    Press does not create workspaces from inside the app. Create the client in the CityWide
                    dashboard and have the client user sign in with{" "}
                    <strong className="text-foreground">Continue with CityWide Digital</strong>.
                  </p>
                </div>
                <div>
                  <h3 className={h3Class}>The client signed in, but no workspace opened</h3>
                  <p className={`mt-1 text-sm ${bodyClass}`}>
                    Check that the dashboard user is linked to a dashboard workspace/tenant and has a valid
                    Press role. If the dashboard returns no tenant, Press cannot create or open a workspace.
                  </p>
                </div>
                <div>
                  <h3 className={h3Class}>The workspace shows the wrong client</h3>
                  <p className={`mt-1 text-sm ${bodyClass}`}>
                    Press opens the dashboard-selected tenant stored on the Press user during sign-in. Have
                    the user start the sign-in again from the intended client workspace in the CityWide
                    dashboard.
                  </p>
                </div>
                <div>
                  <h3 className={h3Class}>Can I invite a new client as a member of my agency workspace?</h3>
                  <p className={`mt-1 text-sm ${bodyClass}`}>
                    That gives them access to the agency workspace; it does not give them a separate client
                    workspace. To create a separate workspace, set the client up in the dashboard and have
                    them sign in there.
                  </p>
                </div>
                <div>
                  <h3 className={h3Class}>What if the client already has a Press account?</h3>
                  <p className={`mt-1 text-sm ${bodyClass}`}>
                    Press finds the existing account by email and links the dashboard tenant to it. It does
                    not create a second user account for the same email.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
