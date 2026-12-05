import InboxLanding from "@/private/pages/InboxLanding";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("inbox", "src/app/(glass)/inbox/page.tsx");

export default function Page() {
  return <InboxLanding />;
}

