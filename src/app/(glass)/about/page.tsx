import { Suspense } from "react";

import About from "@/private/pages/About";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("about", "src/app/(glass)/about/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <About />
    </Suspense>
  );
}
