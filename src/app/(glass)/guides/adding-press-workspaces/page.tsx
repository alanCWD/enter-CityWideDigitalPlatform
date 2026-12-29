import AddingPressWorkspaces from "@/private/pages/AddingPressWorkspaces";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () =>
  publicMetadata("adding-press-workspaces", "src/app/(glass)/guides/adding-press-workspaces/page.tsx");

export default function Page() {
  return <AddingPressWorkspaces />;
}
