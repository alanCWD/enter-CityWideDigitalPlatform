import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Globe2,
  History,
  Loader2,
  RefreshCw,
  Settings2,
  Unplug,
} from "lucide-react";
import type { MenuData, MenuSource, Restaurant, SyncResult } from "./types";
import { formatDateTime } from "./utils";

interface MenuSyncPanelProps {
  restaurant: Restaurant;
  data: MenuData;
  busy: boolean;
  dirty: boolean;
  onSync: (action: "check" | "push" | "pull", force: boolean) => Promise<SyncResult | null>;
  onSourceChange: (source: MenuSource) => Promise<void>;
  onCurrencyChange: (currency: string) => Promise<void>;
  onEditConnection: () => void;
}

const buttonBase =
  "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

export function MenuSyncPanel({
  restaurant,
  data,
  busy,
  dirty,
  onSync,
  onSourceChange,
  onCurrencyChange,
  onEditConnection,
}: MenuSyncPanelProps) {
  const [eligible, setEligible] = useState<boolean | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [currency, setCurrency] = useState(data.currency);
  const isGoogle = data.menuSource === "google";
  const linkedToGoogle = Boolean(restaurant.googleConnectionId);
  const actionsDisabled = busy || dirty || !linkedToGoogle;

  useEffect(() => {
    setEligible(null);
    setLocalError(null);
  }, [restaurant.id, data.menuSource]);

  useEffect(() => {
    setCurrency(data.currency);
  }, [data.currency]);

  const handleCheck = async () => {
    setLocalError(null);
    const result = await onSync("check", false);
    if (!result) return;
    const canEdit = result.can_have_food_menus === true;
    setEligible(canEdit);
    if (!canEdit) {
      setLocalError("Google does not offer menu editing for this location.");
    }
  };

  const handlePush = async () => {
    setLocalError(null);
    if (eligible !== true) {
      const result = await onSync("check", false);
      if (!result) return;
      if (result.can_have_food_menus !== true) {
        setEligible(false);
        setLocalError("Google does not offer menu editing for this location.");
        return;
      }
      setEligible(true);
    }
    await onSync("push", false);
  };

  const handlePull = async (force: boolean) => {
    setLocalError(null);
    if (force) {
      const confirmed = window.confirm(
        "This restaurant is website-managed. Pulling from Google will replace the website menu with Google's menu. Continue?",
      );
      if (!confirmed) return;
    }
    await onSync("pull", force);
  };

  const handleForcePush = async () => {
    setLocalError(null);
    const confirmed = window.confirm(
      "This restaurant is Google-managed. Pushing from the website will replace Google's menu with the website menu. Continue?",
    );
    if (!confirmed) return;
    if (eligible !== true) {
      const result = await onSync("check", false);
      if (!result) return;
      if (result.can_have_food_menus !== true) {
        setEligible(false);
        setLocalError("Google does not offer menu editing for this location.");
        return;
      }
      setEligible(true);
    }
    await onSync("push", true);
  };

  const handleSourceChange = async () => {
    setLocalError(null);
    if (isGoogle) {
      const confirmed = window.confirm(
        "Switch to website-managed? Google will keep its current menu until you push from the website. The website menu will stop receiving Google updates.",
      );
      if (!confirmed) return;
      await onSourceChange("site");
    } else {
      const confirmed = window.confirm(
        "Switch to Google-managed? The website menu will be replaced by the Google menu when the import runs. The editor becomes read-only.",
      );
      if (!confirmed) return;
      await onSourceChange("google");
    }
  };

  const handleCurrencySave = async () => {
    const value = currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(value)) {
      setLocalError("Use a three-letter currency code, for example CAD.");
      return;
    }
    setLocalError(null);
    await onCurrencyChange(value);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="rounded-xl border border-border bg-card p-4 dark:border-white/8 dark:bg-[#111E33]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl ${isGoogle ? "bg-[#0078D7]/15 text-[#5BB8FF]" : "bg-[#22C55E]/15 text-[#22C55E]"}`}>
              <Globe2 className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-bold text-foreground">{isGoogle ? "Google-managed menu" : "Website-managed menu"}</h3>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${isGoogle ? "bg-[#0078D7]/15 text-[#5BB8FF]" : "bg-[#22C55E]/15 text-[#22C55E]"}`}>
                  {isGoogle ? "Google is the source" : "Website is the source"}
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-muted-foreground">
                {isGoogle
                  ? "Google changes are imported into the website menu. The editor is read-only until you switch the menu source back to the website."
                  : "The public menu always renders from the restaurant site. Push when you want Google to mirror the website menu."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onEditConnection}
            disabled={dirty || busy}
            title={dirty ? "Save or discard menu changes before changing the connection" : undefined}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[10px] font-bold text-muted-foreground hover:bg-muted/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Settings2 className="h-3.5 w-3.5" /> Connection
          </button>
        </div>

        {!linkedToGoogle && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-yellow-400/25 bg-yellow-400/10 p-3 text-[11px] text-yellow-200">
            <Unplug className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            <div>
              This restaurant has no Google connection linked. <button type="button" onClick={onEditConnection} className="font-bold underline">Link one in the connection settings</button> to check eligibility and sync.
            </div>
          </div>
        )}

        {dirty && (
          <div className="mt-3 rounded-lg border border-border bg-background/40 p-3 text-[11px] text-muted-foreground">
            You have unsaved menu changes. Save or discard them before syncing.
          </div>
        )}

        {localError && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-400/10 p-3 text-[11px] text-red-200">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" /> {localError}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {isGoogle ? (
            <>
              <button
                type="button"
                onClick={() => handlePull(false)}
                disabled={actionsDisabled}
                className={`${buttonBase} bg-[#0078D7] text-white hover:bg-[#00447A]`}
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowDownToLine className="h-3.5 w-3.5" />}
                Import from Google
              </button>
              <button
                type="button"
                onClick={handleCheck}
                disabled={actionsDisabled}
                className={`${buttonBase} border border-border text-foreground hover:bg-muted/60`}
              >
                <RefreshCw className="h-3.5 w-3.5" /> Check eligibility
              </button>
              <button
                type="button"
                onClick={handleForcePush}
                disabled={actionsDisabled}
                className={`${buttonBase} border border-yellow-400/30 text-yellow-200 hover:bg-yellow-400/10`}
              >
                <ArrowUpFromLine className="h-3.5 w-3.5" /> Overwrite Google from website…
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handlePush}
                disabled={actionsDisabled}
                className={`${buttonBase} bg-[#0078D7] text-white hover:bg-[#00447A]`}
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUpFromLine className="h-3.5 w-3.5" />}
                Push to Google
              </button>
              <button
                type="button"
                onClick={handleCheck}
                disabled={actionsDisabled}
                className={`${buttonBase} border border-border text-foreground hover:bg-muted/60`}
              >
                <RefreshCw className="h-3.5 w-3.5" /> Check eligibility
              </button>
              <button
                type="button"
                onClick={() => handlePull(true)}
                disabled={actionsDisabled}
                className={`${buttonBase} border border-yellow-400/30 text-yellow-200 hover:bg-yellow-400/10`}
              >
                <ArrowDownToLine className="h-3.5 w-3.5" /> Overwrite website from Google…
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleSourceChange}
            disabled={busy || dirty}
            className={`${buttonBase} border border-border text-foreground hover:bg-muted/60`}
          >
            {isGoogle ? "Switch to website-managed" : "Switch to Google-managed"}
          </button>
        </div>

        {eligible === false && (
          <p className="mt-3 text-[11px] text-yellow-200">Google does not offer menu editing for this location.</p>
        )}
        {eligible === true && (
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[#22C55E]">
            <CheckCircle2 className="h-3.5 w-3.5" /> This location can have Google food menus.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-border pt-3 dark:border-white/8">
          <label className="space-y-1">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Menu currency</span>
            <input
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              maxLength={3}
              className="w-20 rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-xs uppercase text-foreground focus:border-[#0078D7] focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={handleCurrencySave}
            disabled={busy || currency.trim().toUpperCase() === data.currency}
            className={`${buttonBase} border border-border text-foreground hover:bg-muted/60`}
          >
            Save currency
          </button>
          <span className="pb-2 text-[10px] text-muted-foreground">Used for prices on the restaurant website.</span>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-4 dark:border-white/8 dark:bg-[#111E33]">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#5BB8FF]" />
          <h3 className="text-xs font-bold text-foreground">Sync status</h3>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
          <div>
            <dt className="text-muted-foreground">Last pushed</dt>
            <dd className="mt-0.5 font-semibold text-foreground">{formatDateTime(data.sync.lastPushedAt)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last pulled</dt>
            <dd className="mt-0.5 font-semibold text-foreground">{formatDateTime(data.sync.lastPulledAt)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-muted-foreground">Last result</dt>
            <dd className="mt-0.5 font-semibold text-foreground">
              {data.sync.status || data.sync.message ? `${data.sync.status ?? "Result"}${data.sync.message ? ` — ${data.sync.message}` : ""}` : "No sync recorded yet"}
            </dd>
          </div>
        </dl>

        <div className="mt-4 border-t border-border pt-3 dark:border-white/8">
          <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Recent sync runs</h4>
          {data.sync.runs.length === 0 ? (
            <p className="mt-2 text-[11px] text-muted-foreground">No sync runs yet.</p>
          ) : (
            <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
              {data.sync.runs.map((run) => (
                <li key={run.id} className="rounded-lg border border-border bg-background/35 p-2 text-[10px] dark:border-white/8">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold capitalize text-foreground">{run.action}</span>
                    <span className={`rounded-full px-1.5 py-0.5 font-bold ${run.status === "ok" || run.status === "success" ? "bg-[#22C55E]/15 text-[#22C55E]" : run.status === "error" || run.status === "failed" ? "bg-red-400/15 text-red-300" : "bg-muted/60 text-muted-foreground"}`}>
                      {run.status}
                    </span>
                  </div>
                  <div className="mt-1 text-muted-foreground">{formatDateTime(run.createdAt)}</div>
                  {(run.sections != null || run.items != null) && (
                    <div className="mt-1 text-muted-foreground">
                      {run.sections != null ? `${run.sections} sections` : ""}{run.sections != null && run.items != null ? " · " : ""}{run.items != null ? `${run.items} items` : ""}
                    </div>
                  )}
                  {run.message && <p className="mt-1 text-muted-foreground">{run.message}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
