import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Link2, AlertCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { GoogleConnectionOption, Restaurant, RestaurantInput } from "./types";

interface RestaurantConnectionFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurant: Restaurant | null;
  googleConnections: GoogleConnectionOption[];
  saving: boolean;
  disabled?: boolean;
  onSave: (input: RestaurantInput) => Promise<void>;
}

const inputClass =
  "w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#0078D7] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export function RestaurantConnectionForm({
  open,
  onOpenChange,
  restaurant,
  googleConnections,
  saving,
  disabled,
  onSave,
}: RestaurantConnectionFormProps) {
  const [name, setName] = useState("");
  const [siteUrl, setSiteUrl] = useState("");
  const [menuPageUrl, setMenuPageUrl] = useState("");
  const [functionsBaseUrl, setFunctionsBaseUrl] = useState("");
  const [googleConnectionId, setGoogleConnectionId] = useState("");
  const [gbpAccountId, setGbpAccountId] = useState("");
  const [gbpLocationId, setGbpLocationId] = useState("");
  const [gbpMenuName, setGbpMenuName] = useState("Menu");
  const [menuPageTouched, setMenuPageTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(restaurant?.name ?? "");
    setSiteUrl(restaurant?.siteUrl ?? "");
    setMenuPageUrl(restaurant?.menuPageUrl ?? "");
    setFunctionsBaseUrl(restaurant?.functionsBaseUrl ?? "");
    setGoogleConnectionId(restaurant?.googleConnectionId ?? "");
    setGbpAccountId(restaurant?.gbpAccountId ?? "");
    setGbpLocationId(restaurant?.gbpLocationId ?? "");
    setGbpMenuName(restaurant?.gbpMenuName || "Menu");
    setMenuPageTouched(Boolean(restaurant?.menuPageUrl));
    setFormError(null);
  }, [open, restaurant]);

  const selectedConnection = useMemo(
    () => googleConnections.find((connection) => connection.id === googleConnectionId) ?? null,
    [googleConnections, googleConnectionId],
  );

  const handleSiteUrlChange = (value: string) => {
    setSiteUrl(value);
    if (!menuPageTouched) {
      const clean = value.trim().replace(/\/+$/, "");
      setMenuPageUrl(clean ? `${clean}/menu` : "");
    }
  };

  const handleConnectionChange = (value: string) => {
    setGoogleConnectionId(value);
    const connection = googleConnections.find((item) => item.id === value);
    if (!connection) return;
    if (!gbpAccountId && connection.googleAccountId) setGbpAccountId(connection.googleAccountId);
    if (!gbpLocationId && connection.locationId) setGbpLocationId(connection.locationId);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!name.trim()) return setFormError("Give the restaurant a name.");
    if (!siteUrl.trim()) return setFormError("Enter the restaurant's public site address.");
    if (!functionsBaseUrl.trim()) return setFormError("Enter the site's Enter Cloud functions address ending in /functions/v1.");

    try {
      const cleanSite = new URL(siteUrl.trim());
      if (!/^https?:$/.test(cleanSite.protocol)) throw new Error("protocol");
    } catch {
      return setFormError("The site address must be a full http:// or https:// URL.");
    }
    try {
      const cleanFunctions = new URL(functionsBaseUrl.trim());
      if (cleanFunctions.protocol !== "https:") throw new Error("protocol");
      if (!cleanFunctions.pathname.replace(/\/+$/, "").endsWith("/functions/v1")) throw new Error("path");
    } catch {
      return setFormError("The functions address must be an https:// URL ending in /functions/v1.");
    }

    try {
      await onSave({
        id: restaurant?.id,
        name: name.trim(),
        siteUrl: siteUrl.trim(),
        menuPageUrl: menuPageUrl.trim() || `${siteUrl.trim().replace(/\/+$/, "")}/menu`,
        functionsBaseUrl: functionsBaseUrl.trim(),
        gbpAccountId: gbpAccountId.trim() || null,
        gbpLocationId: gbpLocationId.trim() || null,
        gbpMenuName: gbpMenuName.trim() || "Menu",
        googleConnectionId: googleConnectionId || null,
      });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "The restaurant connection could not be saved.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-border bg-card dark:bg-[#111E33]">
        <DialogHeader>
          <DialogTitle>{restaurant ? "Restaurant connection" : "Add a restaurant"}</DialogTitle>
          <DialogDescription>
            Point the dashboard at the restaurant's site and, optionally, the Google connection used for menu sync.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {disabled && (
            <div className="flex items-start gap-2 rounded-lg border border-yellow-400/25 bg-yellow-400/10 p-3 text-[11px] text-yellow-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              Connection saving will be enabled when the restaurant menu service is active.
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Restaurant name</span>
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="Pho Breeze" />
            </label>

            <label className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Public site address</span>
              <input className={inputClass} value={siteUrl} onChange={(event) => handleSiteUrlChange(event.target.value)} placeholder="https://phobreeze.ca" />
            </label>

            <label className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Menu page address</span>
              <input
                className={inputClass}
                value={menuPageUrl}
                onChange={(event) => { setMenuPageTouched(true); setMenuPageUrl(event.target.value); }}
                placeholder="https://phobreeze.ca/menu"
              />
            </label>

            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Enter Cloud functions address</span>
              <input
                className={inputClass}
                value={functionsBaseUrl}
                onChange={(event) => setFunctionsBaseUrl(event.target.value)}
                placeholder="https://…/functions/v1"
              />
              <span className="block text-[10px] text-muted-foreground">The site's functions base address. It must end in /functions/v1.</span>
            </label>
          </div>

          <div className="rounded-xl border border-border bg-background/40 p-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Link2 className="h-3.5 w-3.5 text-[#5BB8FF]" />
                <h3 className="text-xs font-bold text-foreground">Google Business Profile</h3>
              </div>
              <Link to="/gbp" className="text-[10px] font-bold text-[#5BB8FF] hover:underline">Manage Google connections</Link>
            </div>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Google connection</span>
              <select className={inputClass} value={googleConnectionId} onChange={(event) => handleConnectionChange(event.target.value)}>
                <option value="">Not linked</option>
                {googleConnections.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.clientLabel}{connection.businessName && connection.businessName !== connection.clientLabel ? ` — ${connection.businessName}` : ""}
                  </option>
                ))}
              </select>
              {selectedConnection && !selectedConnection.hasRefreshToken && (
                <span className="block text-[10px] text-red-300">This Google connection has no stored refresh token. Reconnect it from Google connections before syncing.</span>
              )}
              {selectedConnection && !selectedConnection.locationId && (
                <span className="block text-[10px] text-yellow-300">This connection has no Google location recorded. You can enter it below.</span>
              )}
            </label>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Account ID</span>
                <input className={inputClass} value={gbpAccountId} onChange={(event) => setGbpAccountId(event.target.value)} placeholder="Optional" />
              </label>
              <label className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Location ID</span>
                <input className={inputClass} value={gbpLocationId} onChange={(event) => setGbpLocationId(event.target.value)} placeholder="Optional" />
              </label>
              <label className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Google menu name</span>
                <input className={inputClass} value={gbpMenuName} onChange={(event) => setGbpMenuName(event.target.value)} placeholder="Menu" />
              </label>
            </div>
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              The Google connection's refresh token stays in the dashboard. Each sync mints a short-lived access token on the server; it is never shown in this form or sent to your browser.
            </p>
          </div>

          {formError && (
            <p className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-400/10 p-3 text-[11px] text-red-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" /> {formError}
            </p>
          )}

          <DialogFooter>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted/60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={disabled || saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0078D7] px-4 py-2 text-xs font-bold text-white hover:bg-[#00447A] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {restaurant ? "Save connection" : "Add restaurant"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
