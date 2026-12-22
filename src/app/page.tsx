import "../styles/capsule-theme.css";

import Home from "@/private/pages/Home";
import { publicMetadata } from "@/lib/public-metadata";
import { JsonLd } from "@/components/seo/json-ld";
import { websiteJsonLd } from "@/seo/jsonld";
import { fallbackLng } from "@/i18n/util";

export const generateMetadata = () => publicMetadata("home", "src/app/page.tsx");

export default function Page() {
  return (
    <>
      <JsonLd data={websiteJsonLd(fallbackLng)} />
      <Home />
    </>
  );
}

