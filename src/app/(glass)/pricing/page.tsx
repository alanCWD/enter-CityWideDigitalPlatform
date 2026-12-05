import { Suspense } from "react";

import Pricing from "@/private/pages/Pricing";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("pricing", "src/app/(glass)/pricing/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Pricing />
    </Suspense>
  );
}
