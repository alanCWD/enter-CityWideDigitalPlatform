import type { Metadata } from "next";
import type { ReactNode } from "react";

import "@fontsource/inter/300.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";

import "../index.css";
import "../styles/dashboard-theme.css";
import "../styles/glass-theme.css";
import "../styles/capsule-theme.css";

import { Providers } from "@/components/providers";
import { JsonLd } from "@/components/seo/json-ld";
import { GoogleAnalytics } from "@/components/measurement/google-analytics";
import { GoogleAnalyticsHead } from "@/components/measurement/google-analytics-head";
import { EnterAnalytics } from "@/enter/analytics";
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
        <GoogleAnalyticsHead />
      </head>
      <body className="flex min-h-screen flex-col">
        <JsonLd data={[websiteJsonLd(lang), organizationJsonLd(lang)]} />
        <Providers>{children}</Providers>
        <EnterAnalytics />
        <GoogleAnalytics lang={lang} />
      </body>
    </html>
  );
}
