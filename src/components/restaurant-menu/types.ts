export type MenuSource = "site" | "google";

export interface GoogleConnectionOption {
  id: string;
  clientLabel: string;
  businessName: string | null;
  googleAccountId: string | null;
  locationId: string | null;
  googleLocationName: string | null;
  hasRefreshToken: boolean;
}

export interface Restaurant {
  id: string;
  name: string;
  siteUrl: string;
  menuPageUrl: string;
  functionsBaseUrl: string;
  gbpAccountId: string | null;
  gbpLocationId: string | null;
  gbpMenuName: string;
  googleConnectionId: string | null;
  menuSourceCached: MenuSource | null;
  menuLastSyncedAt: string | null;
  menuSyncStatus: "ok" | "error" | null;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantInput {
  id?: string;
  name: string;
  siteUrl: string;
  menuPageUrl: string;
  functionsBaseUrl: string;
  gbpAccountId: string | null;
  gbpLocationId: string | null;
  gbpMenuName: string;
  googleConnectionId: string | null;
}

export interface MenuItem {
  id?: string;
  itemNumber: number | null;
  name: string;
  description: string | null;
  priceCents: number;
  abv: number | null;
  options: string[];
  tags: string[];
  isAvailable: boolean;
  sortOrder: number;
}

export interface MenuCategory {
  id?: string;
  slug: string;
  title: string;
  note: string | null;
  groupKey: string | null;
  sortOrder: number;
  isPublished: boolean;
  items: MenuItem[];
}

export interface MenuSyncRun {
  id: string;
  action: string;
  status: string;
  message: string | null;
  createdAt: string | null;
  sections: number | null;
  items: number | null;
}

export interface MenuSyncState {
  lastPushedAt: string | null;
  lastPulledAt: string | null;
  status: string | null;
  message: string | null;
  runs: MenuSyncRun[];
}

export interface MenuData {
  restaurant: Restaurant;
  menuSource: MenuSource;
  currency: string;
  gbp: {
    accountId: string | null;
    locationId: string | null;
    menuName: string;
  };
  categories: MenuCategory[];
  sync: MenuSyncState;
}

export interface MenuSettingsInput {
  menuSource?: MenuSource;
  gbpAccountId?: string | null;
  gbpLocationId?: string | null;
  gbpMenuName?: string;
  currency?: string;
}

export interface SyncResult {
  ok: true;
  action: "check" | "push" | "pull";
  location_id?: string;
  can_have_food_menus?: boolean;
  metadata?: unknown;
  direction?: string;
  sections?: number;
  items?: number;
  message?: string;
  synced_at?: string;
}

export interface MenuSaveResult {
  categories: number;
  items: number;
}
