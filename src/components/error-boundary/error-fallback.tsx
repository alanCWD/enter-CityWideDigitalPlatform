"use client";

import { useEffect, useLayoutEffect } from "react";

import { Button } from "@/components/ui/button";
import { reportCaughtError } from "@/lib/report-caught-error";

type ErrorFallbackProps = {
  error: unknown;
  reset?: () => void;
};

/** Full-page fallback shown when a render error escapes a page or the app shell. */
export const ErrorFallback = ({ error, reset }: ErrorFallbackProps) => {
  useEffect(() => {
    reportCaughtError(error);
  }, [error]);

  // Error details help while building; published builds keep them out of the UI.
  const details =
    process.env.NODE_ENV !== "production" && error instanceof Error
      ? error.message
      : undefined;

  useLayoutEffect(() => {
    // The preview runtime samples the marker after commit; no error details cross this event.
    const notify = () => window.dispatchEvent(new Event("enter:preview-error-boundary"));
    notify();
    return () => { notify(); };
  }, []);

  return (
    <div
      role="alert"
      data-enter-error-boundary="active"
      className="flex min-h-screen items-center justify-center bg-background p-6"
    >
      <div className="w-full max-w-md text-center">
        <h1 className="mb-2 text-2xl font-semibold text-foreground">
          Something went wrong
        </h1>
        <p className="mb-6 text-muted-foreground">
          An unexpected error occurred. Please try again.
        </p>
        {details && (
          <pre className="mb-6 whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-left text-sm text-muted-foreground">
            {details}
          </pre>
        )}
        <div className="flex justify-center gap-3">
          {reset && <Button onClick={reset}>Try again</Button>}
          <Button variant="outline" asChild>
            {/* Global-error also replaces the root layout; recover without a working client router. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- A full document navigation restores failed root providers. */}
            <a href="/">Back to home</a>
          </Button>
        </div>
      </div>
    </div>
  );
};
