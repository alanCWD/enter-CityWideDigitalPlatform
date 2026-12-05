import { Suspense } from "react";

import Contact from "@/private/pages/Contact";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("contact", "src/app/(glass)/contact/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Contact />
    </Suspense>
  );
}
