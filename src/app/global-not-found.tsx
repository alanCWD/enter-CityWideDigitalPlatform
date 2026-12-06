import type { Metadata } from "next";
import "../index.css";
import "../styles/glass-theme.css";

// Exported as dist/404.html: unknown public URLs get a real 404.
export const metadata: Metadata = {
  title: "Page not found | CityWide Digital",
  icons: {
    icon: [
      { url: "/icons/citywide-icon-144.png", type: "image/png", sizes: "144x144" },
      { url: "/icons/citywide-icon.ico", sizes: "16x16 32x32 48x48" },
    ],
    shortcut: "/favicon.ico",
    apple: { url: "/icons/citywide-apple-touch-180.png", type: "image/png", sizes: "180x180" },
  },
};

export default function GlobalNotFound() {
  return (
    <html lang="en-CA">
      <body className="glass-page">
        <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
          <p className="gp-kicker">404 / Page not found</p>
          <h1 className="gp-display mt-5 text-[clamp(2rem,6vw,3.6rem)]">
            That page is not here.
          </h1>
          <p className="gp-lede mt-5 max-w-md text-base">
            The address may have changed, or the link may be out of date. The CityWide Digital
            homepage and guides are still one click away.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <a href="/" className="gp-btn">
              Back to the homepage
            </a>
            <a href="/guides" className="gp-btn-ghost">
              Browse the guides
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
