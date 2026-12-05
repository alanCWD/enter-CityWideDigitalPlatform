import { Suspense } from "react";

import GbpLocalListing from "@/private/pages/GbpLocalListing";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("gbp-local-listing", "src/app/(glass)/gbp-local-listing/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GbpLocalListing />
    </Suspense>
  );
}
