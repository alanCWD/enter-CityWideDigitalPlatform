import { Link } from "react-router-dom";
import { ArrowRight, BookOpen } from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { TopBar } from "@/components/dashboard/TopBar";

type HelpGuide = {
  title: string;
  href: string;
  kicker: string;
  description: string;
  updated?: string;
};

type HelpSection = {
  id: string;
  title: string;
  guides: HelpGuide[];
};

/**
 * Dashboard help hub. Each app's guide and the dashboard navigation guides are
 * listed here so the sidebar keeps a single "Help Guides" entry.
 */
const SECTIONS: HelpSection[] = [
  {
    id: "apps",
    title: "Apps",
    guides: [
      {
        title: "Adding Press workspaces",
        href: "/dashboard/help/adding-press-workspaces",
        kicker: "CityWide Digital Press",
        description:
          "How agencies create Press workspaces for client businesses, and how to add teammates to an existing workspace.",
        updated: "Updated 29 December 2026",
      },
    ],
  },
  {
    id: "dashboard",
    title: "Dashboard navigation",
    guides: [],
  },
];

export function HelpGuides() {
  return (
    <DashboardLayout>
      <TopBar
        title="Help Guides"
        subtitle="Guides for CityWide apps and navigating the dashboard"
      />

      <div className="px-6 py-6">
        <div className="mx-auto max-w-4xl space-y-8">
          {SECTIONS.map((section) => (
            <section key={section.id} aria-labelledby={`help-section-${section.id}`}>
              <div className="mb-3 flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                <h2
                  id={`help-section-${section.id}`}
                  className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
                >
                  {section.title}
                </h2>
              </div>

              {section.guides.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {section.guides.map((guide) => (
                    <Link
                      key={guide.href}
                      to={guide.href}
                      className="group flex flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                        {guide.kicker}
                      </span>
                      <span className="mt-1.5 text-base font-bold text-foreground">{guide.title}</span>
                      <span className="mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">
                        {guide.description}
                      </span>
                      <span className="mt-4 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span>{guide.updated}</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-primary">
                          Open guide
                          <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center">
                  <BookOpen className="mx-auto mb-2 h-5 w-5 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    Dashboard navigation guides will be listed here.
                  </p>
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
