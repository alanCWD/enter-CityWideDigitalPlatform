import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";
import { GlassCTA } from "@/components/marketing/glass/GlassCTA";

/**
 * Guides hub — the discovery layer for CityWide's guides.
 *
 * It links to each article at its one canonical URL and never carries a guide
 * body. Canonical URLs and their crawlable static twins are recorded in
 * docs/guide-canonical-registry.md; add a row there before publishing a guide.
 */
const guides = [
  {
    title: "Google Business Profile–synced websites",
    href: "/google-business-profile-website-sync",
    kicker: "Guide · Synced websites",
    description:
      "How a website is built from your Google Business Profile, and what changes when the profile changes.",
    reviewed: "Reviewed 21 November 2026",
  },
  {
    title: "Your Google Business Profile as the source of truth",
    href: "/gbp-source-of-truth",
    kicker: "Guide · Profile management",
    description:
      "Why the profile should be the master record for your website, social channels and directories.",
    reviewed: "Reviewed 21 November 2026",
  },
  {
    title: "Google Business Profile as your most important local listing",
    href: "/gbp-local-listing",
    kicker: "Guide · Local search",
    description:
      "Why Google Business Profile drives Search, Maps and the Local Pack more than any other listing.",
    reviewed: "Reviewed 21 November 2026",
  },
  {
    title: "Do Google Posts and social media actually help SEO?",
    href: "/google-posts-and-local-seo",
    kicker: "Guide · Local SEO",
    description:
      "What Google posting, social syndication and website content each contribute to local visibility.",
    reviewed: "Reviewed 25 November 2026",
  },
  {
    title: "AI search for local businesses",
    href: "/ai-search-local-businesses",
    kicker: "Guide · AI search",
    description:
      "How AI answer tools find local businesses, and what accurate profile data changes for them.",
    reviewed: "Reviewed 26 November 2026",
  },
  {
    title: "Website best practices for Google: a local business guide",
    href: "/google-website-best-practices",
    kicker: "Guide · Websites",
    description:
      "The pages, titles and technical basics Google's own guidance asks a local site to get right.",
    reviewed: "Reviewed 26 November 2026",
  },
  {
    title: "What CityWide manages on your Google Business Profile",
    href: "/google-business-profile-content",
    kicker: "Guide · Profile content",
    description:
      "The profile content CityWide works with — location details, photos, reviews, posts, menus and services — and the limits Google sets.",
    reviewed: "Reviewed 1 December 2026",
  },
];

export default function Guides() {
  return (
    <Layout variant="glass">
      <GlassHero
        kicker="CityWide Digital · Guides"
        title="Guides to what Google actually reads"
        lede="Long-form answers on Google Business Profile management, local search and AI search — for owners who would rather understand the mechanism than chase a trick."
      >
        <span className="gp-kicker">{guides.length} guides · One address per guide</span>
      </GlassHero>

      <section className="gp-section">
        <div className="gp-shell">
          <ul className="grid gap-5 md:grid-cols-2">
            {guides.map((guide) => (
              <li key={guide.href}>
                <Link
                  to={guide.href}
                  className="gp-panel gp-panel--hover group flex h-full flex-col p-7 md:p-8"
                >
                  <div className="flex items-start justify-between gap-4">
                    <span className="gp-kicker">{guide.kicker}</span>
                    <ArrowUpRight
                      aria-hidden="true"
                      strokeWidth={1.5}
                      className="h-4 w-4 shrink-0 text-[var(--gp-ink-55)] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--gp-ink)]"
                    />
                  </div>
                  <h2 className="mt-6 text-xl font-light leading-snug text-[var(--gp-ink)] md:text-2xl">
                    {guide.title}
                  </h2>
                  <p className="gp-body mt-3 text-sm">{guide.description}</p>
                  <p className="gp-kicker mt-6">{guide.reviewed}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <GlassCTA
        kicker="Next / Put it into practice"
        title="One profile, one set of facts, everywhere"
        lede="Connect your Google Business Profile and let the website, listings and social channels follow it."
      />
    </Layout>
  );
}
