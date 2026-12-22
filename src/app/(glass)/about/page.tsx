import About from "@/private/pages/About";
import { publicMetadata } from "@/lib/public-metadata";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd } from "@/seo/jsonld";

export const generateMetadata = () => publicMetadata("about", "src/app/(glass)/about/page.tsx");

export default function Page() {
  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "About", path: "/about" },
        ])}
      />
      <About />
    </>
  );
}
