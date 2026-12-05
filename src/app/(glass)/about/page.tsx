import About from "@/private/pages/About";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("about", "src/app/(glass)/about/page.tsx");

export default function Page() {
  return <About />;
}

