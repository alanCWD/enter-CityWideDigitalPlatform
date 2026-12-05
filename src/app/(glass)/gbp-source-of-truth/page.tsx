import { Suspense } from "react";

import GbpSourceOfTruth from "@/private/pages/GbpSourceOfTruth";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("gbp-source-of-truth", "src/app/(glass)/gbp-source-of-truth/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GbpSourceOfTruth />
    </Suspense>
  );
}
