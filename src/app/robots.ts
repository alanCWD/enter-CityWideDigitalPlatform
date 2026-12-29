// robots.txt generated at build time. Non-production builds disallow all
// crawling; production follows seo.config.json `indexing` and `ai`.
// The signed-in routes are kept out of the index both by this disallow list
// and by their own noindex headers/document.

import { readFileSync } from "node:fs";
import path from "node:path";
import type { MetadataRoute } from "next";
import { AI_CRAWLERS } from "@/seo/ai-crawlers";
import { resolveContext, siteIndexable } from "@/seo/config";
import { PLATFORM_PUBLISH_SUFFIX, normalizeOrigin } from "../../enter/lib/site-env.mjs";

export const dynamic = "force-static";

/** Enter project id from the generated README project URL (fallback when the build env omits it). */
function readmeProjectId(): string | null {
  try {
    const readme = readFileSync(path.join(process.cwd(), "README.md"), "utf8");
    const match = readme.match(/https:\/\/([a-z0-9-]+)-latest\.preview\.enter\.pro/i);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Host the published site answers on. Search Console validates a declared
 * sitemap against the host the publication was verified on: an origin already
 * on Enter's publish domain wins; otherwise a production build is served and
 * verified on Enter's publish host, so the declaration must use that host too.
 */
function publishedOrigin(fallback: string | null): string | null {
  const injected = normalizeOrigin(process.env.ENTER_SITE_ORIGIN);
  const platformHost = (() => {
    if (injected) {
      try {
        if (new URL(injected).hostname.endsWith(`.${PLATFORM_PUBLISH_SUFFIX}`)) return injected;
      } catch { /* fall through */ }
    }
    // `pnpm seo:verify` builds are local checks, never published.
    if (process.env.ENTER_SEO_VERIFY === "1") return null;
    if (process.env.ENTER_SITE_ENV !== "production") return null;
    const project = String(
      process.env.CLOUDFLARE_PROJECT_NAME || process.env.VITE_ENTER_PROJECT_ID || readmeProjectId() || "",
    )
      .trim()
      .toLowerCase();
    return /^[a-z0-9-]+$/.test(project) ? `https://${project}.${PLATFORM_PUBLISH_SUFFIX}` : null;
  })();
  return platformHost ?? injected ?? fallback;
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
  // Only the review click redirect (/r?tok=…) — a bare "/r" prefix would also
  // match /robots.txt and any public page whose path starts with r.
  "/r?",
];

export default function robots(): MetadataRoute.Robots {
  const ctx = resolveContext();
  if (!siteIndexable(ctx)) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  const policy = (allowed: boolean, disallow: string[] = []) =>
    allowed ? { allow: "/", disallow } : { disallow: "/" };

  // One group per crawler: multi-line User-Agent blocks are valid, but some
  // robots parsers only read the first name, so keep each agent on its own.
  const rules: Array<{ userAgent: string; allow?: string; disallow: string | string[] }> = [];
  const addCrawlers = (agents: readonly string[], allowed: boolean) => {
    for (const userAgent of agents) rules.push({ userAgent, ...policy(allowed, PRIVATE_PATHS) });
  };
  addCrawlers(AI_CRAWLERS.training, ctx.config.ai.ai_train);
  addCrawlers(AI_CRAWLERS.search, ctx.config.ai.search);
  addCrawlers(AI_CRAWLERS.user, ctx.config.ai.ai_input);
  rules.push({ userAgent: "*", ...policy(true, PRIVATE_PATHS) });

  const siteOrigin = publishedOrigin(ctx.origin);
  return {
    rules,
    sitemap: siteOrigin ? `${siteOrigin}/sitemap.xml` : undefined,
  };
}
