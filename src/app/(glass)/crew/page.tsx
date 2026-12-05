import { Suspense } from "react";

import Crew from "@/private/pages/Crew";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("crew", "src/app/(glass)/crew/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Crew />
    </Suspense>
  );
}
