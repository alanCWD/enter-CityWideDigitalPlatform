"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Loader2, ShieldCheck } from "lucide-react";

import { LogoOnDark } from "@/components/branding/Logo";

type Phase = "working" | "error";

type Copy = {
  title: string;
  body: string;
  retry?: boolean;
};

const ERROR_COPY: Record<string, Copy> = {
  missing_token: {
    title: "This link is incomplete",
    body: "It is missing its sign-in token. Open the CityWide dashboard and start the handoff again.",
  },
  invalid_token: {
    title: "This sign-in link isn't valid",
    body: "It may have expired or already been used. Handoff links are only valid for three minutes. Start a new one from the CityWide dashboard.",
  },
  not_staff: {
    title: "Dashboard sign-in isn't enabled for this email",
    body: "Sign in with your password, or ask a CityWide administrator to allow this email for dashboard handoff.",
  },
  account_disabled: {
    title: "This account is disabled",
    body: "Ask a CityWide administrator to restore the account before using dashboard sign-in.",
  },
  not_configured: {
    title: "Dashboard sign-in isn't configured yet",
    body: "The receiving service is missing its shared key. Use the normal sign-in link below, or contact a CityWide administrator.",
  },
  rate_limited: {
    title: "Too many sign-in attempts",
    body: "Wait a minute, then try this link again.",
    retry: true,
  },
  server_error: {
    title: "We couldn't finish signing you in",
    body: "The sign-in service had a problem. Try again, or use the normal sign-in link below.",
    retry: true,
  },
  network_error: {
    title: "We couldn't reach the sign-in service",
    body: "Check your connection and try again.",
    retry: true,
  },
  session_failed: {
    title: "The sign-in couldn't be completed",
    body: "The one-time session token was not accepted. Start a new handoff from the CityWide dashboard.",
  },
};

export default function StaffHandoffPage() {
  const [phase, setPhase] = useState<Phase>("working");
  const [errorCode, setErrorCode] = useState("server_error");
  const started = useRef(false);
  const tokenRef = useRef<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // React Strict Mode can run this effect twice in development; consume the
    // one-time token only once. Ref values survive that remount.
    if (started.current) return;
    started.current = true;

    if (!tokenRef.current) {
      // Read the token from the URL once, then remove it so it is not kept in
      // history, copied by accident or picked up by page analytics.
      const token = new URLSearchParams(window.location.search).get("token")?.trim() ?? "";
      tokenRef.current = token || null;
      if (window.location.search) {
        window.history.replaceState({}, "", window.location.pathname);
      }
    }

    const token = tokenRef.current;
    if (!token) {
      setErrorCode("missing_token");
      setPhase("error");
      return;
    }

    setPhase("working");

    (async () => {
      try {
        // The shared client reads localStorage when it initialises, so it is
        // loaded only here, in the browser. Importing it at module scope would
        // break the static server render of this page.
        const { supabase } = await import("@/integrations/supabase/client");
        const { data, error } = await supabase.functions.invoke("staff-handoff", {
          body: { token },
        });

        let payload = (data ?? null) as { session_token?: unknown; error?: unknown } | null;
        if (error) {
          const response = (error as { context?: Response }).context;
          if (response) {
            try {
              payload = (await response.json()) as { session_token?: unknown; error?: unknown };
            } catch {
              payload = null;
            }
          }
          if (!payload) {
            setErrorCode("network_error");
            setPhase("error");
            return;
          }
        }

        const sessionToken =
          payload && typeof payload.session_token === "string" ? payload.session_token : "";
        if (!sessionToken) {
          const code = payload && typeof payload.error === "string" ? payload.error : "server_error";
          setErrorCode(ERROR_COPY[code] ? code : "server_error");
          setPhase("error");
          return;
        }

        const { error: otpError } = await supabase.auth.verifyOtp({
          type: "magiclink",
          token_hash: sessionToken,
        });
        if (otpError) {
          setErrorCode("session_failed");
          setPhase("error");
          return;
        }

        window.location.replace("/dashboard");
      } catch {
        setErrorCode("network_error");
        setPhase("error");
      }
    })();
  }, [attempt]);

  const retry = () => {
    started.current = false;
    setPhase("working");
    setAttempt((value) => value + 1);
  };

  const copy = ERROR_COPY[errorCode] ?? ERROR_COPY.server_error;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0A1120] px-5 py-12 text-[#EEF1FA]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(0,120,215,0.22),transparent_60%)]"
      />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <LogoOnDark size="lg" />
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111E33]/90 p-7 shadow-[0_24px_80px_rgba(0,0,0,0.45)] backdrop-blur sm:p-8">
          {phase === "working" ? (
            <div role="status" aria-live="polite" className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#0078D7]/30 bg-[#0078D7]/15">
                <Loader2 className="h-6 w-6 animate-spin text-[#49A7FF]" aria-hidden="true" />
              </div>
              <h1 className="mt-5 text-xl font-bold">Signing you in</h1>
              <p className="mt-2 text-sm leading-relaxed text-[#EEF1FA]/65">
                Verifying your CityWide dashboard session and opening the agency workspace.
              </p>
              <p className="mt-5 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EEF1FA]/40">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Secure one-time handoff
              </p>
            </div>
          ) : (
            <div role="alert" aria-live="assertive">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-amber-400/30 bg-amber-400/10">
                  <AlertTriangle className="h-5 w-5 text-amber-300" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-lg font-bold leading-snug">{copy.title}</h1>
                  <p className="mt-2 text-sm leading-relaxed text-[#EEF1FA]/65">{copy.body}</p>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2.5">
                {copy.retry ? (
                  <button
                    type="button"
                    onClick={retry}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0078D7] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0068BD] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#49A7FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111E33]"
                  >
                    Try again
                  </button>
                ) : null}
                <a
                  href="/portal/login"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-[#EEF1FA] transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#49A7FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111E33]"
                >
                  Go to sign-in
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-[#EEF1FA]/40">
          CityWide Digital staff access.{" "}
          <a className="text-[#8CC6FF] underline underline-offset-4 hover:text-white" href="/">
            Back to citywidedigital.ca
          </a>
        </p>
      </div>
    </div>
  );
}
