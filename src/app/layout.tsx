import type { Metadata } from "next";
import type { ReactNode } from "react";

import "@fontsource/inter/latin-300.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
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
  icons: { icon: "/favicon.ico", shortcut: "/favicon.ico", apple: "/favicon.png" },
  robots: defaultPageRobots(resolveContext()),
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
