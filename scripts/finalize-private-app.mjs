// Vite names the app entry after its HTML input. The host rewrite serves
// /app/index.html for the signed-in app's deep links, so normalise the
// filename after each build.
import { copyFileSync, existsSync, mkdirSync, renameSync } from "node:fs";

const source = "public/app/private.html";
const target = "public/app/index.html";

if (existsSync(source)) {
  renameSync(source, target);
} else if (!existsSync(target)) {
  throw new Error("Private app build did not produce public/app/private.html");
}

// The public header links to /portal/login. The host rewrite covers the
// signed-in app's prefixed paths, but this fixed entry also ships as a static
// document so the sign-in link resolves even before the host rule is active.
// Its asset URLs are absolute (/app/assets/...), so the same document works
// at /app/index.html and at /portal/login.
mkdirSync("public/portal", { recursive: true });
copyFileSync(target, "public/portal/login.html");

// Google OAuth returns the browser to /gbp/callback. The host rewrite for the
// private app's /gbp paths is not always active on every custom domain, so
// ship the same app shell at the paths Google and the GBP page need.
mkdirSync("public/gbp", { recursive: true });
copyFileSync(target, "public/gbp.html");
copyFileSync(target, "public/gbp/callback.html");
