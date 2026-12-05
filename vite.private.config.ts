import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

/**
 * Builds only the signed-in app shell. The public marketing site is a Next.js
 * static export; this app is served under /app and at the private route
 * prefixes by the host rewrite.
 */
export default defineConfig({
  plugins: [react()],
  base: "/app/",
  publicDir: false,
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  build: {
    outDir: "public/app",
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, "private.html"),
    },
  },
});
