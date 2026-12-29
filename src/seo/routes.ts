// Public route registry: the single list of pages the static site exposes.
//
// Every public page is registered here with a stable `id`. The id keys the
// SEO overrides and stays the same when the URL changes. The sitemap, the
// per-page metadata and the prerender checks all read this list.

import type { RouteDefinition } from "./types.ts";

export const routes = [
  {
    id: "home",
    name: "Home",
    path: "/",
    changeFrequency: "monthly",
    priority: 1,
  },
  {
    id: "inbox",
    name: "Inbox Pro",
    path: "/inbox",
    changeFrequency: "monthly",
    priority: 0.8,
  },
  {
    id: "services",
    name: "Services",
    path: "/services",
    changeFrequency: "monthly",
    priority: 0.9,
  },
  {
    id: "pricing",
    name: "Pricing",
    path: "/pricing",
    changeFrequency: "monthly",
    priority: 0.8,
  },
  {
    id: "business-online-health-checkout",
    name: "Business Online Health checkout",
    path: "/business-online-health/checkout",
    indexing: "noindex",
    changeFrequency: "yearly",
    priority: 0.1,
  },
  {
    id: "handoff",
    name: "Staff handoff sign-in",
    path: "/handoff",
    indexing: "noindex",
    changeFrequency: "yearly",
    priority: 0.1,
  },
  {
    id: "about",
    name: "About",
    path: "/about",
    changeFrequency: "monthly",
    priority: 0.7,
  },
  {
    id: "crew",
    name: "Crew",
    path: "/crew",
    changeFrequency: "monthly",
    priority: 0.7,
  },
  {
    id: "contact",
    name: "Contact",
    path: "/contact",
    changeFrequency: "monthly",
    priority: 0.7,
  },
  {
    id: "newsroom",
    name: "Newsroom",
    path: "/newsroom",
    changeFrequency: "weekly",
    priority: 0.7,
  },
  {
    id: "guides",
    name: "Guides",
    path: "/guides",
    changeFrequency: "monthly",
    priority: 0.7,
  },
  {
    id: "tools",
    name: "Tools",
    path: "/tools",
    changeFrequency: "monthly",
    priority: 0.7,
  },
  {
    id: "search",
    name: "Search",
    path: "/search",
    indexing: "noindex",
    changeFrequency: "yearly",
    priority: 0.1,
  },
  {
    id: "gbp-website-sync",
    name: "Google Business Profile–synced websites",
    path: "/google-business-profile-website-sync",
    changeFrequency: "yearly",
    priority: 0.6,
  },
  {
    id: "gbp-source-of-truth",
    name: "Google Business Profile as the source of truth",
    path: "/gbp-source-of-truth",
    changeFrequency: "yearly",
    priority: 0.6,
  },
  {
    id: "gbp-local-listing",
    name: "Google Business Profile as the most important local listing",
    path: "/gbp-local-listing",
    changeFrequency: "yearly",
    priority: 0.6,
  },
  {
    id: "google-posts-local-seo",
    name: "Google Posts and local SEO",
    path: "/google-posts-and-local-seo",
    changeFrequency: "yearly",
    priority: 0.6,
  },
  {
    id: "ai-search-local-businesses",
    name: "AI search for local businesses",
    path: "/ai-search-local-businesses",
    changeFrequency: "yearly",
    priority: 0.6,
  },
  {
    id: "website-best-practices",
    name: "Website best practices for Google",
    path: "/google-website-best-practices",
    changeFrequency: "yearly",
    priority: 0.6,
  },
  {
    id: "gbp-content",
    name: "What CityWide manages on a Google Business Profile",
    path: "/google-business-profile-content",
    changeFrequency: "yearly",
    priority: 0.6,
  },
  {
    id: "adding-press-workspaces",
    name: "Adding Press workspaces for agency clients",
    path: "/guides/adding-press-workspaces",
    changeFrequency: "monthly",
    priority: 0.6,
  },
  {
    id: "privacy",
    name: "Privacy Policy",
    path: "/privacy",
    changeFrequency: "yearly",
    priority: 0.3,
  },
  {
    id: "terms",
    name: "Terms of Service",
    path: "/terms",
    changeFrequency: "yearly",
    priority: 0.3,
  },
] satisfies RouteDefinition[];

export type RouteId = (typeof routes)[number]["id"];
