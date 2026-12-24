import type { MenuCategory, MenuItem } from "./types";

export function formatMoney(cents: number, currency = "CAD"): string {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: currency || "CAD" }).format((cents || 0) / 100);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString("en-CA", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function countMenu(categories: MenuCategory[]): { categories: number; items: number } {
  return {
    categories: categories.length,
    items: categories.reduce((total, category) => total + category.items.length, 0),
  };
}

export function countRemovals(
  original: MenuCategory[],
  current: MenuCategory[],
): { categories: number; items: number } {
  const currentCategoryIds = new Set(current.map((category) => category.id).filter(Boolean));
  const currentItemIds = new Set(
    current.flatMap((category) => category.items.map((item) => item.id)).filter(Boolean),
  );

  let categories = 0;
  let items = 0;
  for (const category of original) {
    if (category.id && !currentCategoryIds.has(category.id)) {
      categories += 1;
      items += category.items.length;
      continue;
    }
    for (const item of category.items) {
      if (item.id && !currentItemIds.has(item.id)) items += 1;
    }
  }
  return { categories, items };
}

export function emptyCategory(existing: MenuCategory[]): MenuCategory {
  const base = "new-category";
  let slug = base;
  let n = 2;
  const slugs = new Set(existing.map((category) => category.slug));
  while (slugs.has(slug)) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return {
    slug,
    title: "New category",
    note: null,
    groupKey: null,
    sortOrder: existing.length,
    isPublished: true,
    items: [],
  };
}

export function emptyItem(): MenuItem {
  return {
    itemNumber: null,
    name: "",
    description: null,
    priceCents: 0,
    abv: null,
    options: [],
    tags: [],
    isAvailable: true,
    sortOrder: 0,
  };
}

export function priceInputValue(cents: number): string {
  return (cents / 100).toFixed(2).replace(/\.00$/, "");
}

export function parsePriceInput(value: string): number | null {
  const cleaned = value.replace(/[$,\s]/g, "");
  if (!cleaned) return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const number = Number(cleaned);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number * 100);
}
