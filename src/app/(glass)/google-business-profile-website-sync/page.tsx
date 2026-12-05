import { Suspense } from "react";

import GoogleBusinessProfileWebsiteSync from "@/private/pages/GoogleBusinessProfileWebsiteSync";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("gbp-website-sync", "src/app/(glass)/google-business-profile-website-sync/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GoogleBusinessProfileWebsiteSync />
    </Suspense>
  );
}
