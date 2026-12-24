import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Settings2,
  Utensils,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import {
  MENU_SERVICE_READY,
  MenuApiError,
  listRestaurants,
  loadMenu,
  saveMenu,
  saveMenuSettings,
  saveRestaurant,
  syncMenu,
} from "./api";
import { MenuEditor } from "./MenuEditor";
import { MenuSyncPanel } from "./MenuSyncPanel";
import { RestaurantConnectionForm } from "./RestaurantConnectionForm";
import type {
  GoogleConnectionOption,
  MenuCategory,
  MenuData,
  MenuSource,
  Restaurant,
  RestaurantInput,
  SyncResult,
} from "./types";

function messageOf(error: unknown): string {
  if (error instanceof MenuApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The menu service could not complete that request.";
}

export function RestaurantMenuWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const role = useUserRole(user?.id);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [googleConnections, setGoogleConnections] = useState<GoogleConnectionOption[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [listLoading, setListLoading] = useState(MENU_SERVICE_READY);
  const [listError, setListError] = useState<string | null>(null);

  const [menuData, setMenuData] = useState<MenuData | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);

  const [connectionOpen, setConnectionOpen] = useState(false);
  const [editingRestaurant, setEditingRestaurant] = useState<Restaurant | null>(null);
  const [savingConnection, setSavingConnection] = useState(false);

  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const selectedIdRef = useRef(selectedId);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const selectedRestaurant = useMemo(
    () => restaurants.find((restaurant) => restaurant.id === selectedId) ?? menuData?.restaurant ?? null,
    [restaurants, selectedId, menuData],
  );

  const showBanner = (kind: "success" | "error", text: string) => setBanner({ kind, text });

  const loadList = useCallback(async (preferId?: string) => {
    setListLoading(true);
    setListError(null);
    try {
      const data = await listRestaurants();
      setRestaurants(data.restaurants);
      setGoogleConnections(data.googleConnections);
      setSelectedId((current) => {
        const next = preferId ?? current;
        if (next && data.restaurants.some((restaurant) => restaurant.id === next)) return next;
        return data.restaurants[0]?.id ?? "";
      });
    } catch (error) {
      setListError(messageOf(error));
    } finally {
      setListLoading(false);
    }
  }, []);

  const refreshMenu = useCallback(async (restaurantId: string, showLoading = false) => {
    if (showLoading) setMenuLoading(true);
    setMenuError(null);
    try {
      const data = await loadMenu(restaurantId);
      if (selectedIdRef.current !== restaurantId) return;
      setMenuData(data);
      setRestaurants((current) =>
        current.map((restaurant) =>
          restaurant.id === restaurantId
            ? {
                ...restaurant,
                menuSourceCached: data.menuSource,
                menuLastSyncedAt: data.sync.lastPushedAt ?? data.sync.lastPulledAt ?? restaurant.menuLastSyncedAt,
              }
            : restaurant,
        ),
      );
    } catch (error) {
      if (selectedIdRef.current !== restaurantId) return;
      setMenuData(null);
      setMenuError(messageOf(error));
    } finally {
      if (showLoading) setMenuLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!MENU_SERVICE_READY || role.loading || !role.isAgency) {
      if (!role.loading && !role.isAgency) setListLoading(false);
      return;
    }
    void loadList();
  }, [role.loading, role.isAgency, loadList]);

  useEffect(() => {
    setDirty(false);
    setBanner(null);
    if (!MENU_SERVICE_READY || !selectedId || role.loading || !role.isAgency) {
      setMenuData(null);
      setMenuError(null);
      return;
    }
    void refreshMenu(selectedId, true);
  }, [selectedId, role.loading, role.isAgency, refreshMenu]);

  const handleSaveConnection = async (input: RestaurantInput) => {
    setSavingConnection(true);
    setBanner(null);
    try {
      const data = await saveRestaurant(input);
      setConnectionOpen(false);
      setEditingRestaurant(null);
      await loadList(data.restaurant.id);
      if (selectedIdRef.current === data.restaurant.id) {
        await refreshMenu(data.restaurant.id, true);
      }
      showBanner("success", `${data.restaurant.name} saved.`);
    } catch (error) {
      showBanner("error", messageOf(error));
      throw error;
    } finally {
      setSavingConnection(false);
    }
  };

  const handleSaveMenu = async (categories: MenuCategory[]): Promise<boolean> => {
    if (!selectedId) return false;
    setBusy(true);
    setBanner(null);
    try {
      const result = await saveMenu(selectedId, categories);
      showBanner("success", `Saved ${result.categories} categories and ${result.items} items to the restaurant site.`);
      await refreshMenu(selectedId, false);
      return true;
    } catch (error) {
      showBanner("error", messageOf(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async (action: "check" | "push" | "pull", force: boolean): Promise<SyncResult | null> => {
    if (!selectedId) return null;
    setBusy(true);
    setBanner(null);
    try {
      const result = await syncMenu(selectedId, action, force);
      if (action === "check") {
        showBanner(
          result.can_have_food_menus === false ? "error" : "success",
          result.can_have_food_menus === false
            ? "Google does not offer menu editing for this location."
            : "Google can edit food menus for this location.",
        );
      } else {
        showBanner(
          "success",
          result.message || `Google ${action === "push" ? "received the website menu" : "menu imported into the website"}.`,
        );
      }
      await refreshMenu(selectedId, false);
      return result;
    } catch (error) {
      showBanner("error", messageOf(error));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleSourceChange = async (source: MenuSource) => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
    let switched = false;
    try {
      await saveMenuSettings(selectedId, { menuSource: source });
      switched = true;
      if (source === "google") {
        await syncMenu(selectedId, "pull", false);
        showBanner("success", "Switched to Google-managed and imported the Google menu.");
      } else {
        showBanner("success", "Switched to website-managed. The editor is now available.");
      }
    } catch (error) {
      if (switched && source === "google") {
        showBanner("error", `Menu source switched to Google, but the import failed: ${messageOf(error)}`);
      } else {
        showBanner("error", messageOf(error));
      }
    } finally {
      await refreshMenu(selectedId, false);
      setBusy(false);
    }
  };

  const handleCurrencyChange = async (currency: string) => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
    try {
      await saveMenuSettings(selectedId, { currency });
      showBanner("success", `Menu currency set to ${currency}.`);
      await refreshMenu(selectedId, false);
    } catch (error) {
      showBanner("error", messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const openNewConnection = () => {
    setEditingRestaurant(null);
    setConnectionOpen(true);
  };

  const openEditConnection = () => {
    if (!selectedRestaurant) return;
    setEditingRestaurant(selectedRestaurant);
    setConnectionOpen(true);
  };

  if (authLoading || role.loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-border bg-card p-10 text-xs text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Checking access…
      </div>
    );
  }

  if (!role.isAgency) {
    return (
      <div className="rounded-xl border border-yellow-400/25 bg-yellow-400/10 p-5 text-xs text-yellow-100">
        Restaurant menu management is available to agency staff only.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 dark:border-white/8 dark:bg-[#111E33]">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Utensils className="h-4 w-4 flex-shrink-0 text-[#5BB8FF]" />
          <select
            aria-label="Restaurant"
            value={selectedId}
            onChange={(event) => {
              const next = event.target.value;
              if (dirty && !window.confirm("Discard your unsaved menu changes and switch restaurants?")) return;
              setDirty(false);
              setSelectedId(next);
            }}
            disabled={!MENU_SERVICE_READY || restaurants.length === 0}
            className="max-w-[280px] rounded-lg border border-border bg-background/60 px-3 py-1.5 text-xs font-semibold text-foreground focus:border-[#0078D7] focus:outline-none disabled:opacity-50"
          >
            {restaurants.length === 0 && <option value="">No restaurants yet</option>}
            {restaurants.map((restaurant) => (
              <option key={restaurant.id} value={restaurant.id}>{restaurant.name}</option>
            ))}
          </select>
          {selectedRestaurant && (
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
              <a
                href={selectedRestaurant.menuPageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-foreground"
              >
                Public menu <ExternalLink className="h-3 w-3" />
              </a>
              <span>·</span>
              <span className="truncate">{selectedRestaurant.functionsBaseUrl}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedRestaurant && (
            <button
              type="button"
              onClick={openEditConnection}
              disabled={!MENU_SERVICE_READY || dirty}
              title={dirty ? "Save or discard menu changes before changing the connection" : undefined}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-bold text-foreground hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Settings2 className="h-3.5 w-3.5" /> Connection settings
            </button>
          )}
          <button
            type="button"
            onClick={openNewConnection}
            disabled={dirty}
            title={dirty ? "Save or discard menu changes before adding a restaurant" : undefined}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0078D7] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#00447A] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add restaurant
          </button>
        </div>
      </div>

      {banner && (
        <div className={`flex items-start gap-2 rounded-xl border p-3 text-[11px] ${banner.kind === "success" ? "border-[#22C55E]/25 bg-[#22C55E]/10 text-[#86efac]" : "border-red-400/25 bg-red-400/10 text-red-200"}`}>
          {banner.kind === "success" ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" /> : <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />}
          <span>{banner.text}</span>
        </div>
      )}

      {!MENU_SERVICE_READY ? (
        <section className="rounded-xl border border-border bg-card p-6 text-center dark:border-white/8 dark:bg-[#111E33]">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#0078D7]/15 text-[#5BB8FF]">
            <Utensils className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-foreground">Connect a restaurant menu</h3>
          <p className="mx-auto mt-1 max-w-xl text-[11px] leading-relaxed text-muted-foreground">
            The menu workspace is ready. Restaurant connection saving and live menu loading will be enabled once the menu service is connected.
            No sample menu is shown here.
          </p>
          <button
            type="button"
            onClick={openNewConnection}
            className="mt-4 inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-[11px] font-bold text-foreground hover:bg-muted/60"
          >
            <Plus className="h-3.5 w-3.5" /> Preview a restaurant connection
          </button>
        </section>
      ) : listLoading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card p-10 text-xs text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading restaurants…
        </div>
      ) : listError ? (
        <div className="rounded-xl border border-red-400/25 bg-red-400/10 p-5">
          <p className="flex items-start gap-2 text-xs text-red-200"><AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" /> {listError}</p>
          <button
            type="button"
            onClick={() => void loadList()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-300/25 px-3 py-1.5 text-[11px] font-bold text-red-100 hover:bg-red-400/10"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </button>
        </div>
      ) : restaurants.length === 0 ? (
        <section className="rounded-xl border border-border bg-card p-6 text-center dark:border-white/8 dark:bg-[#111E33]">
          <h3 className="text-sm font-bold text-foreground">No restaurants connected</h3>
          <p className="mx-auto mt-1 max-w-lg text-[11px] leading-relaxed text-muted-foreground">
            Add a restaurant with its public site and Enter Cloud functions address. Then the dashboard can load its real menu and sync it with Google Business Profile.
          </p>
          <button
            type="button"
            onClick={openNewConnection}
            className="mt-4 inline-flex items-center gap-1 rounded-lg bg-[#0078D7] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#00447A]"
          >
            <Plus className="h-3.5 w-3.5" /> Add a restaurant
          </button>
        </section>
      ) : selectedId && menuLoading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card p-10 text-xs text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading the restaurant menu…
        </div>
      ) : selectedId && menuError ? (
        <div className="rounded-xl border border-red-400/25 bg-red-400/10 p-5">
          <p className="flex items-start gap-2 text-xs text-red-200"><AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" /> {menuError}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void refreshMenu(selectedId, true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/25 px-3 py-1.5 text-[11px] font-bold text-red-100 hover:bg-red-400/10"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </button>
            <button
              type="button"
              onClick={openEditConnection}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/25 px-3 py-1.5 text-[11px] font-bold text-red-100 hover:bg-red-400/10"
            >
              <Settings2 className="h-3.5 w-3.5" /> Check connection settings
            </button>
            <Link to="/gbp" className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/25 px-3 py-1.5 text-[11px] font-bold text-red-100 hover:bg-red-400/10">
              Google connections <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      ) : menuData && selectedRestaurant ? (
        <>
          <MenuSyncPanel
            restaurant={selectedRestaurant}
            data={menuData}
            busy={busy}
            dirty={dirty}
            onSync={handleSync}
            onSourceChange={handleSourceChange}
            onCurrencyChange={handleCurrencyChange}
            onEditConnection={openEditConnection}
          />
          <MenuEditor
            initialCategories={menuData.categories}
            currency={menuData.currency}
            readOnly={menuData.menuSource === "google"}
            saving={busy}
            onSave={handleSaveMenu}
            onDirtyChange={setDirty}
          />
        </>
      ) : null}

      <RestaurantConnectionForm
        open={connectionOpen}
        onOpenChange={(open) => {
          setConnectionOpen(open);
          if (!open) setEditingRestaurant(null);
        }}
        restaurant={editingRestaurant}
        googleConnections={googleConnections}
        saving={savingConnection}
        disabled={!MENU_SERVICE_READY}
        onSave={handleSaveConnection}
      />
    </div>
  );
}
