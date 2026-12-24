import { supabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";
import type {
  GoogleConnectionOption,
  MenuCategory,
  MenuData,
  MenuSaveResult,
  MenuSettingsInput,
  Restaurant,
  RestaurantInput,
  SyncResult,
} from "./types";

/**
 * The restaurant workspace is shipped ahead of its backend connection so staff
 * can see the setup flow without sample menu data. Flip this when the
 * restaurant-menu backend function and restaurant records are available.
 */
export const MENU_SERVICE_READY = true;

export class MenuApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public googleStatus?: number,
  ) {
    super(message);
  }
}

async function callMenuApi<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new MenuApiError(401, "session_expired", "Your session has expired. Sign in again to continue.");
  }

  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/functions/v1/restaurant-menu`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${data.session.access_token}`,
        apikey: SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new MenuApiError(0, "network_error", "The dashboard service did not respond. Check your connection and try again.");
  }

  const payload = await response.json().catch(() => ({})) as {
    ok?: boolean;
    code?: string;
    error?: string;
    googleStatus?: number;
  } & Record<string, unknown>;

  if (!response.ok || payload.ok === false) {
    throw new MenuApiError(
      response.status || 500,
      payload.code ?? "menu_service_error",
      payload.error ?? "The menu service could not complete that request.",
      payload.googleStatus,
    );
  }

  return payload as T;
}

export async function listRestaurants(): Promise<{
  restaurants: Restaurant[];
  googleConnections: GoogleConnectionOption[];
}> {
  return callMenuApi({ action: "list-restaurants" });
}

export async function saveRestaurant(input: RestaurantInput): Promise<{ restaurant: Restaurant }> {
  return callMenuApi({ action: "save-restaurant", restaurant: input });
}

export async function loadMenu(restaurantId: string): Promise<MenuData> {
  return callMenuApi({ action: "load-menu", restaurantId });
}

export async function saveMenu(
  restaurantId: string,
  categories: MenuCategory[],
  settings?: MenuSettingsInput,
): Promise<MenuSaveResult> {
  return callMenuApi({ action: "save-menu", restaurantId, categories, settings });
}

export async function saveMenuSettings(
  restaurantId: string,
  settings: MenuSettingsInput,
): Promise<{ settings: MenuSettingsInput }> {
  return callMenuApi({ action: "save-settings", restaurantId, settings });
}

export async function syncMenu(
  restaurantId: string,
  action: "check" | "push" | "pull",
  force = false,
): Promise<SyncResult> {
  return callMenuApi({ action: "sync", restaurantId, syncAction: action, force });
}
