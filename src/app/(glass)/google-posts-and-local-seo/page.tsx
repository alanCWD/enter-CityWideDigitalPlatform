import { Suspense } from "react";

import GooglePostsAndLocalSeo from "@/private/pages/GooglePostsAndLocalSeo";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("google-posts-local-seo", "src/app/(glass)/google-posts-and-local-seo/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GooglePostsAndLocalSeo />
    </Suspense>
  );
}
