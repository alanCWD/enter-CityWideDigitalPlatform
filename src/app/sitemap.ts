// Static export: /sitemap.xml is generated at build time from the registered
// public routes. It must not touch request-time APIs (headers/cookies); a
// static export that sees them can fail to emit the route, leaving Search
// Console without a valid sitemap.
//
// URLs come from the canonical page records (resolvePage), so the listed set
// is exactly the indexable public routes: noindex routes, private areas and
// their prefixes never appear here.

import type { MetadataRoute } from "next";
import { resolveContext } from "@/seo/config";
import { allRoutes, routeEntries } from "@/seo/registry";
import { resolvePage } from "@/seo/resolve";

export const revalidate = false;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ctx = resolveContext();
  if (!ctx.origin) return [];

  const items: MetadataRoute.Sitemap = [];
  for (const route of allRoutes()) {
    for (const entry of await routeEntries(route)) {
      for (const lang of ctx.languages) {
        const page = resolvePage(ctx, route, lang, entry.params);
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
