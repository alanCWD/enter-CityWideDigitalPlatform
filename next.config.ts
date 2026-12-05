import type { NextConfig } from "next";
import { withEnter } from "./enter/next.mjs";

// Project-level Next.js options go here. `withEnter` adds the platform
// contract (static output, preview instrumentation, dev proxy support) and
// must stay the default export wrapper.
const nextConfig: NextConfig = {
  // Existing CityWide URLs are slashless; keep them that way.
  trailingSlash: false,
  typescript: { tsconfigPath: "tsconfig.next.json" },
};

export default withEnter(nextConfig);
