// /sitemap.xml is generated at build time from the registered public routes.
// It must not touch request-time APIs (headers/cookies); a static export that
// sees them can fail to emit the route, leaving Search Console without a
// valid sitemap.
//
// URLs come from the canonical page records (resolvePage), so the listed set
// is exactly the indexable public routes: noindex routes, private areas and
// their prefixes never appear here.

import type { MetadataRoute } from "next";
import { resolveContext } from "@/seo/config";
import { allRoutes, routeEntries } from "@/seo/registry";
import { resolvePage } from "@/seo/resolve";
import { PLATFORM_PUBLISH_SUFFIX, normalizeOrigin } from "../../enter/lib/site-env.mjs";

export const revalidate = false;

/**
 * Host the published site answers on. Search Console validates the sitemap
 * against the host it was published to: when the platform injects a primary
 * domain, that domain wins; otherwise a production build is served on Enter's
 * own publish host, and a sitemap that lists a different (custom) domain is
 * rejected as URLs not allowed for the property.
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

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ctx = resolveContext();
  const origin = publishedOrigin(ctx.origin);
  if (!origin) return [];

  // Resolve every page against the origin the sitemap is published on, so the
  // listed URLs (and any language alternates) stay on one host.
  const siteCtx = { ...ctx, origin };
  const items: MetadataRoute.Sitemap = [];
  for (const route of allRoutes()) {
    for (const entry of await routeEntries(route)) {
      for (const lang of ctx.languages) {
        const page = resolvePage(siteCtx, route, lang, entry.params);
        if (page.indexing !== "index" || !page.url) continue;
        // Only declare language alternates when the page actually has them.
        const alternates = Object.keys(page.alternates).length
          ? { languages: page.alternates }
          : undefined;
        items.push({
          url: page.url,
          lastModified: entry.lastModified,
          changeFrequency: route.changeFrequency,
          priority: route.priority,
          ...(alternates ? { alternates } : {}),
        });
      }
    }
  }
  return items;
}
