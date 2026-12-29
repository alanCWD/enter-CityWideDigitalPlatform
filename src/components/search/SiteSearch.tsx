"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type SearchEntry = {
  title: string;
  href: string;
  kicker: string;
  description: string;
};

// Every entry is a real public page on this site. Search stays client-side over
// this static list so the page works from the static export with no server.
const ENTRIES: SearchEntry[] = [
  {
    title: "CityWide Digital",
    href: "/",
    kicker: "Page · Home",
    description:
      "Your Google Business Profile synced to a live website, social posts, listing details and reviews.",
  },
  {
    title: "Services",
    href: "/services",
    kicker: "Page · Services",
    description:
      "What CityWide Digital manages for your Google Business Profile, website, social channels and listings.",
  },
  {
    title: "Pricing",
    href: "/pricing",
    kicker: "Page · Pricing",
    description: "Starter, Growth and Pro plans with a 30-day free trial and no setup fees.",
  },
  {
    title: "About",
    href: "/about",
    kicker: "Page · About",
    description: "Who CityWide Digital is, the problem it solves and how the service works.",
  },
  {
    title: "Crew",
    href: "/crew",
    kicker: "Page · Crew",
    description: "The people behind CityWide Digital and the work they do.",
  },
  {
    title: "Contact",
    href: "/contact",
    kicker: "Page · Contact",
    description: "Get in touch with CityWide Digital to ask a question or book a demo call.",
  },
  {
    title: "Newsroom",
    href: "/newsroom",
    kicker: "Page · Newsroom",
    description:
      "CityWide Digital announcements, product updates and press coverage, with links to the full newsroom.",
  },
  {
    title: "Guides",
    href: "/guides",
    kicker: "Page · Guides",
    description:
      "Guides and updates on Google Business Profile, local search, AI search and the CityWide tools.",
  },
  {
    title: "Tools",
    href: "/tools",
    kicker: "Page · Tools",
    description: "Free CityWide Digital tools for local businesses and their websites.",
  },
  {
    title: "Inbox Pro",
    href: "/inbox",
    kicker: "Product · Inbox",
    description:
      "How the dashboard Inbox brings customer conversations together, and the planned standalone app.",
  },
  {
    title: "Adding Press workspaces for agency clients",
    href: "/guides/adding-press-workspaces",
    kicker: "Guide · CityWide Digital Press",
    description:
      "How agencies create Press workspaces for client businesses, and how to add teammates to an existing workspace.",
  },
  {
    title: "Google Business Profile–synced websites",
    href: "/google-business-profile-website-sync",
    kicker: "Guide · Synced websites",
    description:
      "How a website is built from your Google Business Profile, and what changes when the profile changes.",
  },
  {
    title: "Your Google Business Profile as the source of truth",
    href: "/gbp-source-of-truth",
    kicker: "Guide · Profile management",
    description:
      "Why the profile should be the master record for your website, social channels and directories.",
  },
  {
    title: "Google Business Profile as your most important local listing",
    href: "/gbp-local-listing",
    kicker: "Guide · Local search",
    description:
      "Why Google Business Profile drives Search, Maps and the Local Pack more than any other listing.",
  },
  {
    title: "Do Google Posts and social media actually help SEO?",
    href: "/google-posts-and-local-seo",
    kicker: "Guide · Local SEO",
    description:
      "What Google posting, social syndication and website content each contribute to local visibility.",
  },
  {
    title: "What CityWide manages on your Google Business Profile",
    href: "/google-business-profile-content",
    kicker: "Guide · Profile content",
    description:
      "The profile content CityWide works with — location details, photos, reviews, posts, menus and services — and the limits Google sets.",
  },
  {
    title: "AI search for local businesses",
    href: "/ai-search-local-businesses",
    kicker: "Guide · AI search",
    description:
      "How AI answer tools find local businesses, and what accurate profile data changes for them.",
  },
  {
    title: "Website best practices for Google: a local business guide",
    href: "/google-website-best-practices",
    kicker: "Guide · Websites",
    description:
      "The pages, titles and technical basics Google's own guidance asks a local site to get right.",
  },
];

export default function SiteSearch() {
  const [query, setQuery] = useState("");

  // The static export cannot read the query string at build time; pick up
  // /search?q=... after hydration so the page HTML stays complete without JS.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setQuery(q);
  }, []);

  const results = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return ENTRIES;
    return ENTRIES.filter((entry) => {
      const haystack = `${entry.title} ${entry.kicker} ${entry.description}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }, [query]);

  const hasQuery = query.trim().length > 0;

  return (
    <div className="space-y-8">
      <form role="search" action="/search" method="get" className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="site-search-q" className="sr-only">
          Search CityWide Digital
        </label>
        <input
          id="site-search-q"
          name="q"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search guides, pages and tools"
          className="w-full rounded-full border border-white/15 bg-white/5 px-5 py-3 text-base text-[var(--gp-ink)] placeholder:text-[var(--gp-ink-55)] focus:border-white/40 focus:outline-none"
        />
        <button
          type="submit"
          className="gp-kicker shrink-0 rounded-full border border-white/20 px-6 py-3 text-[var(--gp-ink)] transition-colors hover:bg-white/10"
        >
          Search
        </button>
      </form>

      <p className="gp-kicker" role="status" aria-live="polite">
        {hasQuery
          ? `${results.length} ${results.length === 1 ? "result" : "results"} for “${query.trim()}”`
          : "All pages and guides"}
      </p>

      {results.length > 0 ? (
        <ul className="grid gap-5 md:grid-cols-2">
          {results.map((entry) => (
            <li key={entry.href}>
              <Link href={entry.href} className="gp-panel gp-panel--hover block h-full p-7 md:p-8">
                <span className="gp-kicker">{entry.kicker}</span>
                <span className="gp-display mt-4 block text-xl font-light leading-snug text-[var(--gp-ink)] md:text-2xl">
                  {entry.title}
                </span>
                <span className="gp-body mt-3 block text-sm">{entry.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="gp-panel p-7 md:p-8">
          <p className="gp-body text-sm">
            No pages matched that search. Try a shorter phrase, or browse the{" "}
            <Link href="/guides" className="underline">
              Guides
            </Link>{" "}
            hub.
          </p>
        </div>
      )}
    </div>
  );
}
