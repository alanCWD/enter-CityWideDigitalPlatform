import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import PublicLayout from "@/components/layout/PublicLayout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";
import { GlassCTA } from "@/components/marketing/glass/GlassCTA";

/**
 * Guides hub — the discovery layer for CityWide's guides.
 *
 * Sections are the footer's link targets (`/guides#google-business-profile` and
 * so on). Each card links to an article's one canonical URL and never carries a
 * guide body. Canonical URLs and their crawlable static twins are recorded in
 * docs/guide-canonical-registry.md; add a row there before publishing a guide.
 */
type GuideItem = {
  title: string;
  href: string;
  kicker: string;
  description: string;
  updated?: string;
};

type GuideSection = {
  id: string;
  title: string;
  items: GuideItem[];
};

const sections: GuideSection[] = [
  {
    id: "google-business-profile",
    title: "Google Business Profile",
    items: [
      {
        title: "Google Business Profile–synced websites",
        href: "/google-business-profile-website-sync",
        kicker: "Guide · Synced websites",
        description:
          "How a website is built from your Google Business Profile, and what changes when the profile changes.",
        updated: "Updated 21 November 2026",
      },
      {
        title: "Your Google Business Profile as the source of truth",
        href: "/gbp-source-of-truth",
        kicker: "Guide · Profile management",
        description:
          "Why the profile should be the master record for your website, social channels and directories.",
        updated: "Updated 21 November 2026",
      },
      {
        title: "Google Business Profile as your most important local listing",
        href: "/gbp-local-listing",
        kicker: "Guide · Local search",
        description:
          "Why Google Business Profile drives Search, Maps and the Local Pack more than any other listing.",
        updated: "Updated 21 November 2026",
      },
      {
        title: "Do Google Posts and social media actually help SEO?",
        href: "/google-posts-and-local-seo",
        kicker: "Guide · Local SEO",
        description:
          "What Google posting, social syndication and website content each contribute to local visibility.",
        updated: "Updated 25 November 2026",
      },
      {
        title: "What CityWide manages on your Google Business Profile",
        href: "/google-business-profile-content",
        kicker: "Guide · Profile content",
        description:
          "The profile content CityWide works with — location details, photos, reviews, posts, menus and services — and the limits Google sets.",
        updated: "Updated 1 December 2026",
      },
    ],
  },
  {
    id: "ai-search",
    title: "AI Search",
    items: [
      {
        title: "AI search for local businesses",
        href: "/ai-search-local-businesses",
        kicker: "Guide · AI search",
        description:
          "How AI answer tools find local businesses, and what accurate profile data changes for them.",
        updated: "Updated 26 November 2026",
      },
    ],
  },
  {
    id: "websites",
    title: "Websites",
    items: [
      {
        title: "Website best practices for Google: a local business guide",
        href: "/google-website-best-practices",
        kicker: "Guide · Websites",
        description:
          "The pages, titles and technical basics Google's own guidance asks a local site to get right.",
        updated: "Updated 26 November 2026",
      },
      {
        title: "CityWide Pages",
        href: "https://citywide-pages.citywidedigital.ca/",
        kicker: "Product · Facebook pages",
        description:
          "Turn an existing Facebook business page into a real, searchable website that refreshes daily and checks itself against your Google listing.",
      },
    ],
  },
  {
    id: "facebook",
    title: "Facebook",
    items: [
      {
        title: "CityWide Pages",
        href: "https://citywide-pages.citywidedigital.ca/",
        kicker: "Product · Facebook pages",
        description:
          "Turn an existing Facebook business page into a real, searchable website that refreshes daily and checks itself against your Google listing.",
      },
    ],
  },
  {
    id: "instagram",
    title: "Instagram",
    items: [
      {
        title: "The Instagram Creator Guide",
        href: "https://creator-campaigns.citywidedigital.ca/guides/instagram-creator-guide",
        kicker: "Guide · Instagram",
        description:
          "How Instagram's ranking systems decide who sees your content, the three signals that matter, and what creators can act on — with the sourcing limits stated.",
        updated: "Updated 2 December 2026",
      },
    ],
  },
  {
    id: "press",
    title: "Press",
    items: [
      {
        title: "Adding Press workspaces for agency clients",
        href: "/guides/adding-press-workspaces",
        kicker: "Guide · CityWide Digital Press",
        description:
          "How agencies create Press workspaces for client businesses, and how to add teammates to an existing workspace.",
        updated: "Updated 29 December 2026",
      },
    ],
  },
  {
    id: "products",
    title: "Products",
    items: [
      {
        title: "Inbox Pro",
        href: "/inbox",
        kicker: "Product · Inbox",
        description:
          "How the dashboard Inbox brings customer conversations together, and the planned standalone app.",
      },
      {
        title: "CityWide Pages",
        href: "https://citywide-pages.citywidedigital.ca/",
        kicker: "Product · Facebook pages",
        description:
          "Turn an existing Facebook business page into a real, searchable website that refreshes daily and checks itself against your Google listing.",
      },
      {
        title: "DNS Health Checker",
        href: "https://domain-dns-health-checker.citywidedigital.ca/",
        kicker: "Product · Domain health",
        description:
          "A free, read-only check of a domain's public DNS — delegation, address records, email, SPF, DMARC, CAA and DNSSEC — with the evidence and the fix.",
      },
      {
        title: "Website Security Check",
        href: "https://website-security.citywidedigital.ca/",
        kicker: "Product · Website security",
        description:
          "A free, read-only check of homepage security: the headers it sends, whether HTTPS is enforced, and risky files left exposed once ownership is confirmed.",
      },
      {
        title: "Online Health Report",
        href: "https://online-health.citywidedigital.ca/",
        kicker: "Product · Online health",
        description:
          "A live, plain-English snapshot of a website, Google Business Profile, speed, search visibility, listings and operations — and what CityWide is improving.",
      },
      {
        title: "Verified Business Identity",
        href: "https://verified-business.citywidedigital.ca/",
        kicker: "Product · Verified identity",
        description:
          "One canonical record for a business's name, hours, address and category — signed by CityWide and verifiable by anyone with the link.",
      },
    ],
  },
];

function GuideCard({ guide }: { guide: GuideItem }) {
  const className = "gp-panel gp-panel--hover group flex h-full flex-col p-7 md:p-8";
  const body = (
    <>
      <div className="flex items-start justify-between gap-4">
        <span className="gp-kicker">{guide.kicker}</span>
        <ArrowUpRight
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-4 w-4 shrink-0 text-[var(--gp-ink-55)] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--gp-ink)]"
        />
      </div>
      <h3 className="mt-6 text-xl font-light leading-snug text-[var(--gp-ink)] md:text-2xl">{guide.title}</h3>
      <p className="gp-body mt-3 text-sm">{guide.description}</p>
      {guide.updated ? <p className="gp-kicker mt-6">{guide.updated}</p> : null}
    </>
  );

  // Guides owned by another CityWide product keep their canonical URL on their
  // own hostname; link out rather than routing into this app.
  if (/^https?:\/\//.test(guide.href)) {
    return (
      <a href={guide.href} className={className}>
        {body}
      </a>
    );
  }

  return (
    <Link href={guide.href} className={className}>
      {body}
    </Link>
  );
}

export default function Guides() {
  return (
    <PublicLayout variant="glass">
      <GlassHero
        kicker="CityWide Digital · Guides"
        title="Guides to the latest updates to Google, Meta and AI browsers"
        lede="Answers and updates on the latest shifts on Google Business Profile management, local search, AI search and the CityWide Digital tools and products that run alongside them."
      >
        <span className="gp-kicker">Policy Updates &amp; CityWide Digital Commentary</span>
      </GlassHero>

      <section className="gp-section">
        <div className="gp-shell space-y-12 md:space-y-16">
          {sections.map((section) => {
            const headingId = `${section.id}-heading`;
            const count = section.items.length;
            return (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={headingId}
                className="scroll-mt-24"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3 border-b border-white/10 pb-4">
                  <h2 id={headingId} className="gp-display text-[clamp(1.5rem,3vw,2.1rem)]">
                    {section.title}
                  </h2>
                  <span className="gp-kicker">
                    {count === 0 ? "No guides yet" : `${count} ${count === 1 ? "guide" : "guides"}`}
                  </span>
                </div>

                {count > 0 ? (
                  <ul className="mt-6 grid gap-5 md:grid-cols-2">
                    {section.items.map((guide) => (
                      <li key={guide.href}>
                        <GuideCard guide={guide} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-5 max-w-xl text-sm text-[var(--gp-ink-55)]">
                    No guides in this section yet. New guides are added here when they publish.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      </section>

      <GlassCTA
        kicker="Next / Put it into practice"
        title="One profile, one set of facts, everywhere"
        lede="Connect your Google Business Profile and let the website, listings and social channels follow it."
      />
    </PublicLayout>
  );
}
