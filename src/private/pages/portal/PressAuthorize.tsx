import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { Logo, LogoOnDark } from "@/components/branding/Logo";

type PressRole = "owner" | "editor" | "author";

type TenantChoice = {
  id: string;
  name: string;
  slug: string;
  role: PressRole;
};

type IssueResponse = {
  redirect_url?: string;
  expires_in?: number;
  selection_required?: boolean;
  tenants?: TenantChoice[];
  error?: string;
  message?: string;
};

async function functionErrorMessage(error: unknown): Promise<string> {
  const context = (error as { context?: { json?: () => Promise<unknown>; text?: () => Promise<string> } }).context;
  if (context?.json) {
    try {
      const payload = (await context.json()) as { error?: string; message?: string };
      if (payload?.message) return payload.message;
      if (payload?.error) return payload.error;
    } catch { /* response body was not JSON */ }
  }
  if (context?.text) {
    try {
      const text = await context.text();
      if (text) return text.slice(0, 200);
    } catch { /* response body was already consumed */ }
  }
  return (error as Error)?.message || "Could not start Press sign-in.";
}

/**
 * Dashboard start URL for CityWide Digital Press SSO.
 *
 * Press sends the browser here. A signed-in dashboard user is resolved to one
 * of their linked client workspaces; this page asks the press-auth function for
 * a short-lived one-time token and sends the browser to Press with it.
 */
export default function PressAuthorize() {
  const [searchParams] = useSearchParams();
  const requestedTenant = searchParams.get("tenant") ?? undefined;
  const { session, loading: authLoading } = useAuth();
  const { isAdmin, isAgency } = useUserRole(session?.user?.id);

  const [status, setStatus] = useState<"loading" | "redirecting" | "choose" | "error">("loading");
  const [tenants, setTenants] = useState<TenantChoice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const start = useCallback(async (tenantId?: string) => {
    setError(null);
    setStatus("loading");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke<IssueResponse>("press-auth", {
        body: { action: "issue", ...(tenantId ? { tenant_id: tenantId } : {}) },
      });
      if (invokeError) {
        setError(await functionErrorMessage(invokeError));
        setStatus("error");
        return;
      }
      if (data?.redirect_url) {
        setStatus("redirecting");
        window.location.assign(data.redirect_url);
        return;
      }
      if (data?.selection_required && data.tenants?.length) {
        setTenants(data.tenants);
        setStatus("choose");
        return;
      }
      setError(data?.message ?? data?.error ?? "Could not start Press sign-in.");
      setStatus("error");
    } catch (e) {
      setError((e as Error).message || "Could not start Press sign-in.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (authLoading || !session || started.current) return;
    started.current = true;
    void start(requestedTenant);
  }, [authLoading, session, requestedTenant, start]);

  const destination = isAdmin || isAgency ? "/dashboard" : "/portal";
  const destinationLabel = isAdmin || isAgency ? "Back to dashboard" : "Back to portal";

  return (
    <div className="min-h-screen portal-auth-bg flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center justify-center mb-5" aria-label="CityWide Digital — home">
            <>
              <Logo size="lg" className="dark:hidden" />
              <LogoOnDark size="lg" className="hidden dark:block" />
            </>
          </Link>
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-muted-foreground">
            CityWide Digital · Press
          </p>
        </div>

        <div className="bg-card rounded-2xl border border-border p-6 shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
          {status === "choose" ? (
            <>
              <h1 className="text-2xl font-bold text-foreground">Choose a workspace</h1>
              <p className="text-sm text-muted-foreground mt-2">
                Your CityWide dashboard account can open more than one Press workspace. Choose the client to continue with.
              </p>
              <div className="mt-5 space-y-2.5">
                {tenants.map((tenant) => (
                  <button
                    key={tenant.id}
                    type="button"
                    onClick={() => void start(tenant.id)}
                    className="w-full flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3.5 py-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/5 focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">{tenant.name}</span>
                      <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {tenant.role}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </>
          ) : status === "error" ? (
            <>
              <h1 className="text-2xl font-bold text-foreground">Couldn't open Press</h1>
              <p className="text-sm text-muted-foreground mt-2">
                We couldn't start your CityWide Digital Press session.
              </p>
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
                <p className="text-[12px] leading-relaxed text-red-300">{error}</p>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void start(requestedTenant)}
                  className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Try again
                </button>
                <Link
                  to={destination}
                  className="inline-flex items-center justify-center rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/40"
                >
                  {destinationLabel}
                </Link>
              </div>
            </>
          ) : (
            <div className="py-6 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" aria-hidden="true" />
              <h1 className="mt-4 text-lg font-bold text-foreground">
                {status === "redirecting" ? "Opening CityWide Digital Press…" : "Checking your dashboard access…"}
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {status === "redirecting"
                  ? "You'll be taken to your Press workspace in a moment."
                  : "We're matching your CityWide account to its client workspace."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
