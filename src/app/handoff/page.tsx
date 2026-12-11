import StaffHandoffPage from "@/components/handoff/StaffHandoffPage";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("handoff", "src/app/handoff/page.tsx");

export default function Page() {
  return <StaffHandoffPage />;
}
