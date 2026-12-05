import type { Metadata } from "next";

import { getT } from "@/i18n/server";
import { fallbackLng } from "@/i18n/util";
import { buildPageMetadata } from "@/seo/metadata";

/**
 * Builds the head for a registered public page from its locale copy. Every
 * public route calls this so title, description, canonical, Open Graph,
 * Twitter and robots stay consistent.
 */
export async function publicMetadata(routeId: string, file: string): Promise<Metadata> {
  const t = await getT(fallbackLng);
  return buildPageMetadata({
    routeId,
    lang: fallbackLng,
    defaults: {
      title: t(`seo.${routeId}.title`),
      description: t(`seo.${routeId}.description`),
    },
    file,
  });
}
