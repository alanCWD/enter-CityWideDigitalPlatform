import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // src/components/ui/** is shadcn scaffolding: generated vendor-style code
  // the user never wrote. enter/** is platform-owned build tooling.
  globalIgnores([
    "**/.test-runtime/**",
    ".enter/migration/**",
    ".open-next/**",
    ".wrangler/**",
    ".next/**",
    "out/**",
    "dist/**",
    "reports/**",
    "public/app/**",
    "src/main.tsx",
    "next-env.d.ts",
    "src/components/ui/**",
    "enter/**",
    ".browser/**",
  ]),
  {
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "@typescript-eslint/no-unused-vars": "off",
      // The CityWide copy uses typographic apostrophes in JSX text, and the
      // signed-in app keeps plain <a> links because it is a client-rendered
      // surface served outside the Next router.
      "react/no-unescaped-entities": "off",
      "@next/next/no-html-link-for-pages": "off",
      "react-hooks/static-components": "warn",
      "react-hooks/use-memo": "warn",
      "react-hooks/void-use-memo": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/globals": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/error-boundaries": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/set-state-in-render": "warn",
      "react-hooks/config": "warn",
      "react-hooks/gating": "warn",
    },
  },
]);
