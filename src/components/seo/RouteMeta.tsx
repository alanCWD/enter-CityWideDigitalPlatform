import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const ORIGIN = "https://www.citywidedigital.ca";

type PageMeta = {
  title: string;
  description: string;
};

const DEFAULT_META: PageMeta = {
  title: "CityWide Digital — Managed Digital Presence for Local Businesses",
  description:
    "CityWide Digital connects your Google Business Profile to a live website, all your social channels, and every major directory — automatically.",
};

const PUBLIC_META: Record<string, PageMeta> = {
  "/": {
    title: "CityWide Digital — Your Business Website Runs Itself Online",
    description:
      "CityWide Digital connects your Google Business Profile to a live website, your social channels and 40+ directories — automatically. Plans from $197/mo CAD.",
  },
  "/inbox": {
    title: "Inbox Pro | CityWide Digital Guide",
    description: "Learn how the dashboard Inbox organizes conversations and explore the planned standalone app.",
  },
  "/services": {
    title: "Services — GBP-Synced Websites, Social Sync, Listings & Reviews | CityWide Digital",
    description:
      "Every CityWide service: a website that syncs from your Google Business Profile, one-click social publishing, accurate directory listings and a review engine.",
  },
  "/pricing": {
    title: "Pricing — CityWide Digital",
    description:
      "Starter $197/mo, Growth $397/mo, Pro $597/mo CAD plus GST. 30-day free trial, no card required, no setup fee, cancel anytime.",
  },
  "/about": {
    title: "About CityWide Digital — Managed Local Presence",
    description:
      "Why CityWide Digital builds websites around the Google Business Profile, how setup works, and the questions local business owners ask before starting.",
  },
  "/crew": {
    title: "Crew — The Team Behind CityWide Digital",
    description:
      "Meet the crew behind CityWide Digital: the people who build the platform, the niche specialists for restaurants, trades, wholesale, retail and eCommerce, and Rob@ the helpbot.",
  },
  "/contact": {
    title: "Contact CityWide Digital",
    description:
      "Talk to CityWide Digital about a Google Business Profile–synced website, or book a 15-minute demo of the sync in action.",
  },
  "/guides": {
    title: "Guides — Updates to Google, Meta & AI Search | CityWide Digital",
    description:
      "Answers and updates on the latest shifts in Google Business Profile management, local search, AI search and the tools that run alongside them, with CityWide Digital commentary.",
  },
  "/tools": {
    title: "Free Tools for Small Businesses — DNS, SEO & QR Studio | CityWide Digital",
    description:
      "Free tools from CityWide Digital: a Domain DNS Health Checker, an SEO Health Check and QR Studio for print-ready review cards. Read-only checks, nothing uploaded, no account.",
  },
  "/google-business-profile-website-sync": {
    title: "Google Business Profile–Synced Websites | CityWide Digital",
    description:
      "CityWide Digital builds and hosts websites that synchronise name, address, phone, hours, menus, products, posts and reviews from a Google Business Profile. You update Google; the website follows. Plans from $197/mo CAD.",
  },
  "/gbp-source-of-truth": {
    title: "Google Business Profile as Your Source of Truth | CityWide Digital",
    description:
      "Why local businesses should manage name, address, phone, hours, services and posts in Google, and let the website and directories follow automatically.",
  },
  "/gbp-local-listing": {
    title: "Google Business Profile as Your Most Important Local Listing | CityWide Digital",
    description:
      "How Google Business Profile drives local search, Maps and the Local Pack, and how CityWide keeps the website and citations aligned with it.",
  },
  "/google-posts-and-local-seo": {
    title: "Do Google Posts and Social Media Help SEO? | CityWide Digital",
    description:
      "What Google posting, social syndication and website content each contribute to local search visibility — and why the combination matters more than any single channel.",
  },
  "/ai-search-local-businesses": {
    title: "AI Search for Local Businesses | CityWide Digital",
    description:
      "How AI search tools find local businesses, what CityWide's Google Business Profile sync changes, and what no provider can guarantee.",
  },
  "/google-website-best-practices": {
    title: "Website Best Practices for Google: A Local Business Guide | CityWide Digital",
    description:
      "What Google recommends for a local business website: helpful pages, unique titles, clean technical basics, structured data and consistent business facts.",
  },
  "/google-business-profile-content": {
    title: "What CityWide Manages on Your Google Business Profile | CityWide Digital",
    description:
      "What CityWide can manage on a Google Business Profile: location details, photos and video, reviews, posts, menus and services — plus the product-post limit and Google's discontinued Q&A API.",
  },
  "/guides/adding-press-workspaces": {
    title: "Adding Press Workspaces for Agency Clients | CityWide Digital",
    description:
      "How agencies create CityWide Digital Press workspaces for client businesses: set up the client in the dashboard, have them sign in with Continue with CityWide Digital, and manage people in Settings & usage.",
  },
  "/privacy": {
    title: "Privacy Policy — CityWide Digital",
    description: "How CityWide Digital collects, uses and protects business and customer information.",
  },
  "/terms": {
    title: "Terms of Service — CityWide Digital",
    description: "The terms that apply to CityWide Digital services, billing and website subscriptions.",
  },
};

const PRIVATE_PREFIXES = [
  "/business-online-health/checkout",
  "/dashboard",
  "/portal",
  "/admin",
  "/builder",
  "/gbp",
  "/qbo",
  "/auth",
  "/channels",
  "/restaurant",
  "/analytics",
  "/leads",
  "/r",
];

function upsertMeta(attribute: "name" | "property", key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  link.href = href;
}

/**
 * Keeps the document title, description, canonical URL and social tags in step
 * with the public marketing routes. Private application routes are marked
 * noindex and keep the default dashboard metadata.
 */
export function RouteMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = pathname.replace(/\/+$/, "") || "/";
    const page = PUBLIC_META[path];
    const isPrivate = PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
    const meta = page ?? DEFAULT_META;

    document.title = meta.title;
    upsertMeta("name", "description", meta.description);
    upsertMeta("property", "og:title", meta.title);
    upsertMeta("property", "og:description", meta.description);
    upsertMeta("property", "og:url", `${ORIGIN}${path}`);
    upsertMeta("name", "twitter:title", meta.title);
    upsertMeta("name", "twitter:description", meta.description);

    if (page) {
      upsertCanonical(`${ORIGIN}${path === "/" ? "/" : path}`);
      upsertMeta("name", "robots", "index, follow");
    } else {
      document.head.querySelector('link[rel="canonical"]')?.remove();
      upsertMeta("name", "robots", isPrivate ? "noindex, nofollow" : "index, follow");
    }
  }, [pathname]);

  return null;
}
