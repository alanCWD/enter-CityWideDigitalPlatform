import Services from "@/private/pages/Services";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("services", "src/app/(glass)/products/page.tsx");

export default function Page() {
  return <Services />;
}
