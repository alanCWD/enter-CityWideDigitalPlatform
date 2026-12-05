"use client";

import { ErrorFallback } from "@/components/error-boundary/error-fallback";

// Catches render errors from the page subtree, including the [lang] layout.
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorFallback error={error} reset={reset} />;
}
