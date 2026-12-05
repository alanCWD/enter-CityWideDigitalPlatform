import "../styles/capsule-theme.css";

import { Suspense } from "react";

import Home from "@/private/pages/Home";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("home", "src/app/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Home />
    </Suspense>
  );
}
