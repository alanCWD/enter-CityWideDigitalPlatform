import { Suspense } from "react";

import BusinessOnlineHealthCheckout from "@/private/pages/BusinessOnlineHealthCheckout";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("business-online-health-checkout", "src/app/(glass)/business-online-health/checkout/page.tsx");

export default function Page() {
  return (
    <Suspense fallback={null}>
      <BusinessOnlineHealthCheckout />
    </Suspense>
  );
}
