import { Suspense } from "react";

import GoogleBusinessProfileContent from "@/private/pages/GoogleBusinessProfileContent";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("gbp-content", "src/app/(glass)/google-business-profile-content/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GoogleBusinessProfileContent />
    </Suspense>
  );
}
