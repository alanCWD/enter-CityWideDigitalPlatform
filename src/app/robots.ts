// robots.txt generated at build time. Non-production builds disallow all
// crawling; production follows seo.config.json `indexing` and `ai`.
// The signed-in routes are kept out of the index both by this disallow list
// and by their own noindex headers/document.

import type { MetadataRoute } from "next";
import { AI_CRAWLERS } from "@/seo/ai-crawlers";
import { resolveContext, siteIndexable } from "@/seo/config";
import { PLATFORM_PUBLISH_SUFFIX, normalizeOrigin } from "../../enter/lib/site-env.mjs";

export const dynamic = "force-static";

/**
 * Host the published site answers on. Search Console validates a declared
 * sitemap against the host the robots file was published on: an injected
 * primary domain wins; otherwise a production build is served on Enter's own
 * publish host, so the declaration must use that host too.
 */
function publishedOrigin(fallback: string | null): string | null {
  const injected = normalizeOrigin(process.env.ENTER_SITE_ORIGIN);
  if (injected) return injected;
  // `pnpm seo:verify` builds are local checks, never published.
  if (process.env.ENTER_SEO_VERIFY === "1") return fallback;
  const project = String(process.env.CLOUDFLARE_PROJECT_NAME || "").trim().toLowerCase();
  if (process.env.ENTER_SITE_ENV === "production" && /^[a-z0-9-]+$/.test(project)) {
    return `https://${project}.${PLATFORM_PUBLISH_SUFFIX}`;
  }
  return fallback;
}

const PRIVATE_PATHS = [
  "/dashboard",
  "/portal",
  "/admin",
  "/builder",
  "/handoff",
  "/gbp$",
  "/gbp/",
  "/qbo/",
  "/auth/",
  "/channels",
  "/restaurant",
  "/analytics",
  "/leads",
  "/r",
];

export default function robots(): MetadataRoute.Robots {
  const ctx = resolveContext();
  if (!siteIndexable(ctx)) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  const policy = (allowed: boolean, disallow: string[] = []) =>
    allowed ? { allow: "/", disallow } : { disallow: "/" };

  const siteOrigin = publishedOrigin(ctx.origin);
  return {
    rules: [
      { userAgent: [...AI_CRAWLERS.training], ...policy(ctx.config.ai.ai_train, PRIVATE_PATHS) },
      { userAgent: [...AI_CRAWLERS.search], ...policy(ctx.config.ai.search, PRIVATE_PATHS) },
      { userAgent: [...AI_CRAWLERS.user], ...policy(ctx.config.ai.ai_input, PRIVATE_PATHS) },
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    ],
    sitemap: siteOrigin ? `${siteOrigin}/sitemap.xml` : undefined,
  };
}
