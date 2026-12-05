import Contact from "@/private/pages/Contact";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("contact", "src/app/(glass)/contact/page.tsx");

export default function Page() {
  return <Contact />;
}

