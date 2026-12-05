import Guides from "@/private/pages/Guides";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("guides", "src/app/(glass)/guides/page.tsx");

export default function Page() {
  return <Guides />;
}

