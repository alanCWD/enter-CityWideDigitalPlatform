import { Suspense } from "react";

import Tools from "@/private/pages/Tools";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("tools", "src/app/(glass)/tools/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Tools />
    </Suspense>
  );
}
