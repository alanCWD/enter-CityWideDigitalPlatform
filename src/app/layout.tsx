import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";

import "../index.css";

import { JsonLd } from "@/components/seo/json-ld";
import { EnterPreviewInstrumentation } from "@/enter/preview-instrumentation";
import { fallbackLng, getLanguageDirection } from "@/i18n/util";
import { resolveContext } from "@/seo/config";
import { organizationJsonLd, websiteJsonLd } from "@/seo/jsonld";
import { renderPolicyAllowsSeo } from "../../enter/lib/render-policy-values.mjs";
import { defaultPageRobots } from "@/seo/site-indexable";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.citywidedigital.ca"),
  title: "CityWide Digital — Managed Digital Presence for Local Businesses",
  description:
    "CityWide Digital connects your Google Business Profile to a live website, all your social channels, and every major directory — automatically.",
  applicationName: "CityWide Digital",
  authors: [{ name: "CityWide Digital" }],
  verification: {
    google: "Kd6mmxRAITN6kdywW_k0JZoDuJU7xYq7KGKT9h19M7k",
  },
  // Official CityWide lockup. The /icons paths are new, so a browser or CDN
  // cache holding the old template glyph cannot mask the fix.
  icons: {
    icon: [
      { url: "/icons/citywide-icon-144.png", type: "image/png", sizes: "144x144" },
      { url: "/icons/citywide-icon.ico", sizes: "16x16 32x32 48x48" },
    ],
    shortcut: "/favicon.ico",
    apple: { url: "/icons/citywide-apple-touch-180.png", type: "image/png", sizes: "180x180" },
  },
  robots: defaultPageRobots(resolveContext()),
};

export const viewport: Viewport = {
  themeColor: "#0A1120",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const lang = fallbackLng;
  const ctx = resolveContext();
  const publicRoot =
    ctx.defaultLocaleAtRoot &&
    ctx.config.indexing === "index" &&
    renderPolicyAllowsSeo(ctx.renderPolicy, "/");

  return (
    <html
      lang={lang}
      dir={getLanguageDirection(lang)}
      data-enter-public-root={publicRoot ? "true" : undefined}
    >
      <head>
        <EnterPreviewInstrumentation lang={lang} />
      </head>
      <body className="flex min-h-screen flex-col">
        <JsonLd data={[websiteJsonLd(lang), organizationJsonLd(lang)]} />
        {children}
      </body>
    </html>
  );
}
