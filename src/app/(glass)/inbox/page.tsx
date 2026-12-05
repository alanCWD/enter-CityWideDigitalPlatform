import { Suspense } from "react";

import InboxLanding from "@/private/pages/InboxLanding";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("inbox", "src/app/(glass)/inbox/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <InboxLanding />
    </Suspense>
  );
}
