import { Suspense } from "react";

import GoogleWebsiteBestPractices from "@/private/pages/GoogleWebsiteBestPractices";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("website-best-practices", "src/app/(glass)/google-website-best-practices/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GoogleWebsiteBestPractices />
    </Suspense>
  );
}
