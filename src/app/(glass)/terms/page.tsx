import { Suspense } from "react";

import TermsOfService from "@/private/pages/TermsOfService";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("terms", "src/app/(glass)/terms/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TermsOfService />
    </Suspense>
  );
}
