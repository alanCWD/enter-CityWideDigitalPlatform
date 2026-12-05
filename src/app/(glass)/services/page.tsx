import { Suspense } from "react";

import Services from "@/private/pages/Services";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("services", "src/app/(glass)/services/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Services />
    </Suspense>
  );
}
