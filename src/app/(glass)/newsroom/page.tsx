import Newsroom from "@/private/pages/Newsroom";
import { publicMetadata } from "@/lib/public-metadata";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd } from "@/seo/jsonld";

export const generateMetadata = () => publicMetadata("newsroom", "src/app/(glass)/newsroom/page.tsx");

export default function Page() {
  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Newsroom", path: "/newsroom" },
        ])}
      />
      <Newsroom />
    </>
  );
}
