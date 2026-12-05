# Code Guideline

The published site has two surfaces sharing one design system:

- **Public marketing pages** use the Next.js static export in `src/app/`. They are prerendered at build time and carry their own title, description and canonical URL in the HTML.
- **The signed-in app** is the existing Vite/React Router build in `src/private/`. It is client-rendered, noindex, and served under `/app` and at its original private paths by a host rewrite (see `docs/private-app-routing.md`).

## Project structure

```
project-root/
  ├── src/app/                 # Next public routes, layout, 404, robots, sitemap
  ├── src/seo/                 # Public route registry, metadata and SEO helpers
  ├── src/i18n/                # Single-language dictionary loading
  ├── src/components/layout/   # PublicNavbar/PublicFooter (Next) + Navbar/Footer (app)
  ├── src/components/marketing/# Public page sections, shared by public pages
  ├── src/private/             # Vite entry, private router and page components
  ├── src/components/          # Shared UI, dashboard, portal, CRM components
  ├── src/integrations/supabase/ # Generated client and types; never edit
  ├── src/main.tsx             # Protected legacy entry; inactive, do not edit
  ├── enter/                   # Platform build tooling; do not hand-edit
  ├── public/locales/en-CA.json# Public SEO titles, descriptions and UI copy
  ├── public/app/              # Generated private app build; do not edit
  ├── private.html             # Private app Vite entry
  ├── vite.private.config.ts   # Private app build (base /app/, noindex shell)
  └── next.config.ts           # withEnter wrapper; keep it the default export
```

## Adding a public page

1. Register the route in `src/seo/routes.ts` with a stable `id`, `name` and `path`. Use `indexing: "noindex"` for public-but-unlisted pages.
2. Add real `seo.<id>.title` and `seo.<id>.description` entries to `public/locales/en-CA.json` for every language.
3. Create `src/app/<path>/page.tsx`:

   ```tsx
   import { Suspense } from "react";
   import Page from "@/private/pages/YourPage";
   import { publicMetadata } from "@/lib/public-metadata";

   export const generateMetadata = () => publicMetadata("your-id", "src/app/your-path/page.tsx");

   export default function RoutePage() {
     return (
       <Suspense fallback={null}>
         <Page />
       </Suspense>
     );
   }
   ```

4. The page component should render `<PublicLayout variant="glass">` (or `capsule`) and use `next/link`. Add `"use client"` only when it uses state, effects or browser APIs. Keep the visible text in the server-rendered output.
5. The sitemap, canonical, Open Graph, Twitter and robots tags come from `buildPageMetadata`; do not hand-write head tags in the page.
6. `src/pages/` is reserved by Next and must not be recreated. The Vite app's pages live in `src/private/pages/`.

## Adding a signed-in app page

1. Put the page in `src/private/pages/` (grouped by domain when it has several files).
2. Register it in `src/private/router.tsx`. Private pages keep `noindex`; never add them to `src/seo/routes.ts` or the sitemap.
3. The app is built by `pnpm build:app`; it is not prerendered. Browser storage, Supabase and React Router hooks are expected there.
4. If a new private path prefix is added, add the matching host rewrite in `docs/private-app-routing.md` and in Cloudflare.

## Components and styling

- Shared design tokens live in `src/index.css`, `src/styles/capsule-theme.css` and `src/styles/glass-theme.css`.
- Public global CSS is imported once in `src/app/layout.tsx`; do not import global CSS from page components.
- Fonts are self-hosted (`@fontsource/inter`, `@fontsource/ibm-plex-mono`); do not add Google Fonts stylesheets.
- Keep the shadcn UI components in `src/components/ui/`; they are shared by both surfaces.
- Use `lucide-react` for icons.

## Build and checks

- `pnpm dev` builds the private app, then starts Next.
- `pnpm build` builds the private app, statically exports the public site, runs the SEO checks and writes `dist/`.
- `pnpm typecheck` checks the public Next surface. `pnpm lint` covers both surfaces.
- `pnpm seo:verify --strict` must have no blocker or error before publishing.
- HSTS and Content-Security-Policy are host/CDN response headers; they are not set by application code.

## Protected files

- `src/main.tsx` is platform-managed and inactive after the migration. Do not edit, delete or rename it.
- `src/integrations/supabase/client.ts` and `types.ts` are generated. Do not edit them.
- `enter/` is platform tooling. Do not hand-edit it.
