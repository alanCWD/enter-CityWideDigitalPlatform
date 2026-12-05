// Vite names the app entry after its HTML input. The host rewrite serves
// /app/index.html, so normalise the filename after each build.
import { existsSync, renameSync } from "node:fs";

const source = "public/app/private.html";
const target = "public/app/index.html";

if (existsSync(source)) {
  renameSync(source, target);
} else if (!existsSync(target)) {
  throw new Error("Private app build did not produce public/app/private.html");
}
