// robots.txt generated at build time. Non-production builds disallow all
// crawling; production follows seo.config.json `indexing` and `ai`.
// The signed-in routes are kept out of the index both by this disallow list
// and by their own noindex headers/document.

import type { MetadataRoute } from "next";
import { AI_CRAWLERS } from "@/seo/ai-crawlers";
import { resolveContext, siteIndexable } from "@/seo/config";

export const dynamic = "force-static";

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

  return {
    rules: [
      { userAgent: [...AI_CRAWLERS.training], ...policy(ctx.config.ai.ai_train, PRIVATE_PATHS) },
      { userAgent: [...AI_CRAWLERS.search], ...policy(ctx.config.ai.search, PRIVATE_PATHS) },
      { userAgent: [...AI_CRAWLERS.user], ...policy(ctx.config.ai.ai_input, PRIVATE_PATHS) },
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    ],
    sitemap: `${ctx.origin}/sitemap.xml`,
  };
}
