import PrivacyPolicy from "@/private/pages/PrivacyPolicy";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("privacy", "src/app/(glass)/privacy/page.tsx");

export default function Page() {
  return <PrivacyPolicy />;
}

