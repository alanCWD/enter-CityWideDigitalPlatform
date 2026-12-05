import { Suspense } from "react";

import AiSearchLocalBusinesses from "@/private/pages/AiSearchLocalBusinesses";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("ai-search-local-businesses", "src/app/(glass)/ai-search-local-businesses/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AiSearchLocalBusinesses />
    </Suspense>
  );
}
