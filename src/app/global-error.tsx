"use client";

import "./globals.css";
import { ErrorFallback } from "@/components/error-boundary/error-fallback";

// Replaces the root layout when the layout itself throws, so it renders its own
// html/body and cannot rely on providers or translated copy.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <ErrorFallback error={error} reset={reset} />
      </body>
    </html>
  );
}
