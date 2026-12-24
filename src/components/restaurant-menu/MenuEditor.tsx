import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  GripVertical,
  Loader2,
  Plus,
  Trash2,
  Utensils,
} from "lucide-react";
import type { MenuCategory, MenuItem } from "./types";
import {
  countMenu,
  countRemovals,
  emptyCategory,
  emptyItem,
  parsePriceInput,
  priceInputValue,
  slugify,
} from "./utils";

interface DraftItem extends MenuItem {
  priceText: string;
  abvText: string;
  itemNumberText: string;
  optionsText: string;
  tagsText: string;
}

interface DraftCategory {
  id?: string;
  slug: string;
  title: string;
  note: string | null;
  groupKey: string | null;
  isPublished: boolean;
  items: DraftItem[];
}

interface MenuEditorProps {
  initialCategories: MenuCategory[];
  currency: string;
  readOnly: boolean;
  saving: boolean;
  onSave: (categories: MenuCategory[]) => Promise<boolean>;
  onDirtyChange: (dirty: boolean) => void;
}

const inputClass =
  "w-full rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#0078D7] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60";

function toDraftItem(item: MenuItem): DraftItem {
  return {
    ...item,
    options: [...(item.options ?? [])],
    tags: [...(item.tags ?? [])],
    priceText: priceInputValue(item.priceCents ?? 0),
    abvText: item.abv != null ? String(item.abv) : "",
    itemNumberText: item.itemNumber != null ? String(item.itemNumber) : "",
    optionsText: (item.options ?? []).join(", "),
    tagsText: (item.tags ?? []).join(", "),
  };
}

function toDraftCategory(category: MenuCategory): DraftCategory {
  return {
    id: category.id,
    slug: category.slug,
    title: category.title,
    note: category.note,
    groupKey: category.groupKey,
    isPublished: category.isPublished,
    items: category.items.map(toDraftItem),
  };
}

function splitList(value: string): string[] {
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

function toPayloadItem(item: DraftItem, sortOrder: number): MenuItem {
  const priceCents = parsePriceInput(item.priceText);
  const abv = item.abvText.trim() === "" ? null : Number(item.abvText);
  const itemNumber = item.itemNumberText.trim() === "" ? null : Number(item.itemNumberText);
  return {
    id: item.id,
    itemNumber: itemNumber != null && Number.isFinite(itemNumber) ? itemNumber : null,
    name: item.name.trim(),
    description: item.description?.trim() || null,
    priceCents: priceCents ?? 0,
    abv: abv != null && Number.isFinite(abv) ? abv : null,
    options: splitList(item.optionsText),
    tags: splitList(item.tagsText),
    isAvailable: item.isAvailable,
    sortOrder,
  };
}

function toPayload(categories: DraftCategory[]): MenuCategory[] {
  return categories.map((category, categoryIndex) => ({
    id: category.id,
    slug: category.slug.trim(),
    title: category.title.trim(),
    note: category.note?.trim() || null,
    groupKey: category.groupKey?.trim() || null,
    sortOrder: categoryIndex,
    isPublished: category.isPublished,
    items: category.items.map((item, itemIndex) => toPayloadItem(item, itemIndex)),
  }));
}

function newDraftCategory(existing: MenuCategory[]): DraftCategory {
  return toDraftCategory(emptyCategory(existing));
}

export function MenuEditor({
  initialCategories,
  currency,
  readOnly,
  saving,
  onSave,
  onDirtyChange,
}: MenuEditorProps) {
  const [categories, setCategories] = useState<DraftCategory[]>(() => initialCategories.map(toDraftCategory));
  const [dirty, setDirty] = useState(false);
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setCategories(initialCategories.map(toDraftCategory));
    setDirty(false);
    setOpenIndex(initialCategories.length > 0 ? 0 : null);
    setValidationError(null);
  }, [initialCategories]);

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const summary = useMemo(() => countMenu(toPayload(categories)), [categories]);

  const markDirty = () => {
    setDirty(true);
    setValidationError(null);
  };

  const updateCategory = (index: number, patch: Partial<DraftCategory>) => {
    setCategories((current) => current.map((category, i) => (i === index ? { ...category, ...patch } : category)));
    markDirty();
  };

  const updateItem = (categoryIndex: number, itemIndex: number, patch: Partial<DraftItem>) => {
    setCategories((current) =>
      current.map((category, i) =>
        i !== categoryIndex
          ? category
          : {
              ...category,
              items: category.items.map((item, j) => (j === itemIndex ? { ...item, ...patch } : item)),
            },
      ),
    );
    markDirty();
  };

  const moveCategory = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= categories.length) return;
    setCategories((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setOpenIndex(target);
    markDirty();
  };

  const removeCategory = (index: number) => {
    setCategories((current) => current.filter((_, i) => i !== index));
    setOpenIndex((current) => (current === index ? null : current != null && current > index ? current - 1 : current));
    markDirty();
  };

  const addCategory = () => {
    setCategories((current) => [...current, newDraftCategory(toPayload(current))]);
    setOpenIndex(categories.length);
    markDirty();
  };

  const moveItem = (categoryIndex: number, itemIndex: number, direction: -1 | 1) => {
    const target = itemIndex + direction;
    setCategories((current) =>
      current.map((category, i) => {
        if (i !== categoryIndex || target < 0 || target >= category.items.length) return category;
        const items = [...category.items];
        [items[itemIndex], items[target]] = [items[target], items[itemIndex]];
        return { ...category, items };
      }),
    );
    markDirty();
  };

  const addItem = (categoryIndex: number) => {
    setCategories((current) =>
      current.map((category, i) =>
        i === categoryIndex ? { ...category, items: [...category.items, toDraftItem(emptyItem())] } : category,
      ),
    );
    setOpenIndex(categoryIndex);
    markDirty();
  };

  const removeItem = (categoryIndex: number, itemIndex: number) => {
    setCategories((current) =>
      current.map((category, i) =>
        i === categoryIndex ? { ...category, items: category.items.filter((_, j) => j !== itemIndex) } : category,
      ),
    );
    markDirty();
  };

  const validate = (payload: MenuCategory[]): string | null => {
    const slugs = new Set<string>();
    for (let i = 0; i < payload.length; i += 1) {
      const category = payload[i];
      const label = category.title || `Category ${i + 1}`;
      if (!category.title) return `${label} needs a title.`;
      if (!category.slug) return `${label} needs a URL slug.`;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category.slug)) {
        return `${label}'s slug must use lowercase letters, numbers and single hyphens, for example "appetizers".`;
      }
      if (slugs.has(category.slug)) return `Two categories use the slug "${category.slug}". Use a unique slug for each.`;
      slugs.add(category.slug);

      for (let j = 0; j < category.items.length; j += 1) {
        const item = category.items[j];
        const itemLabel = item.name || `Item ${j + 1} in ${label}`;
        if (!item.name) return `${itemLabel} needs a name.`;
        const draft = categories[i]?.items[j];
        if (parsePriceInput(draft?.priceText ?? "") == null) {
          return `${itemLabel} has an invalid price. Use dollars and cents, for example 12.50.`;
        }
        if (draft?.abvText.trim() && !Number.isFinite(Number(draft.abvText))) {
          return `${itemLabel} has an invalid ABV. Use a number or leave it blank.`;
        }
        if (draft?.itemNumberText.trim() && !Number.isFinite(Number(draft.itemNumberText))) {
          return `${itemLabel} has an invalid item number. Use a number or leave it blank.`;
        }
      }
    }
    return null;
  };

  const handleSave = async () => {
    const payload = toPayload(categories);
    const error = validate(payload);
    if (error) {
      setValidationError(error);
      return;
    }

    const removals = countRemovals(initialCategories, payload);
    if (removals.categories > 0 || removals.items > 0) {
      const parts: string[] = [];
      if (removals.categories > 0) parts.push(`${removals.categories} categor${removals.categories === 1 ? "y" : "ies"}`);
      if (removals.items > 0) parts.push(`${removals.items} item${removals.items === 1 ? "" : "s"}`);
      const confirmed = window.confirm(
        `Saving replaces the whole website menu. This will remove ${parts.join(" and ")} from the restaurant site. Continue?`,
      );
      if (!confirmed) return;
    }

    const saved = await onSave(payload);
    if (saved) {
      setDirty(false);
      setValidationError(null);
    }
  };

  const handleDiscard = () => {
    if (!dirty) return;
    if (!window.confirm("Discard your unsaved menu changes?")) return;
    setCategories(initialCategories.map(toDraftCategory));
    setDirty(false);
    setValidationError(null);
  };

  return (
    <section className="rounded-xl border border-border bg-card dark:bg-[#111E33] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 dark:border-white/8">
        <div className="flex items-center gap-2">
          <Utensils className="h-4 w-4 text-[#5BB8FF]" />
          <div>
            <h3 className="text-xs font-bold text-foreground">Website menu</h3>
            <p className="text-[10px] text-muted-foreground">
              {summary.categories} categories · {summary.items} items · {currency}
              {readOnly && " · read-only while Google manages this menu"}
            </p>
          </div>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={addCategory}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-bold text-foreground hover:bg-muted/60"
            >
              <Plus className="h-3.5 w-3.5" /> Add category
            </button>
            {dirty && (
              <button
                type="button"
                onClick={handleDiscard}
                disabled={saving}
                className="rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground hover:bg-muted/60 disabled:opacity-50"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={!dirty || saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0078D7] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#00447A] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? "Saving…" : dirty ? "Save menu" : "Saved"}
            </button>
          </div>
        )}
      </div>

      {validationError && (
        <div className="border-b border-red-400/20 bg-red-400/10 px-4 py-2.5 text-[11px] text-red-200">
          {validationError}
        </div>
      )}

      {categories.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-xs font-semibold text-foreground">This menu has no categories.</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {readOnly ? "Import the menu from Google to see its categories." : "Add a category to start building the menu."}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border dark:divide-white/8">
          {categories.map((category, categoryIndex) => {
            const isOpen = openIndex === categoryIndex;
            return (
              <div key={category.id ?? `${category.slug}-${categoryIndex}`}>
                <div className="flex items-center gap-2 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : categoryIndex)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    aria-expanded={isOpen}
                  >
                    {isOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                    <span className="truncate text-xs font-bold text-foreground">{category.title || "Untitled category"}</span>
                    <span className="rounded-full bg-muted/60 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      {category.items.length} item{category.items.length === 1 ? "" : "s"}
                    </span>
                    {!category.isPublished && (
                      <span className="rounded-full bg-yellow-400/15 px-1.5 py-0.5 text-[10px] font-bold text-yellow-300">Hidden</span>
                    )}
                  </button>
                  {!readOnly && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveCategory(categoryIndex, -1)}
                        disabled={categoryIndex === 0}
                        className="rounded-md p-1 text-muted-foreground hover:bg-muted/60 hover:text-foreground disabled:opacity-30"
                        aria-label="Move category up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveCategory(categoryIndex, 1)}
                        disabled={categoryIndex === categories.length - 1}
                        className="rounded-md p-1 text-muted-foreground hover:bg-muted/60 hover:text-foreground disabled:opacity-30"
                        aria-label="Move category down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCategory(categoryIndex)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-red-400/15 hover:text-red-300"
                        aria-label="Remove category"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {isOpen && (
                  <div className="space-y-3 border-t border-border bg-background/25 px-3 py-3 dark:border-white/8">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Category title</span>
                        <input
                          className={inputClass}
                          value={category.title}
                          disabled={readOnly}
                          onChange={(event) => updateCategory(categoryIndex, { title: event.target.value })}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Slug</span>
                        <input
                          className={inputClass}
                          value={category.slug}
                          disabled={readOnly || Boolean(category.id)}
                          title={category.id ? "Existing categories are matched by slug" : undefined}
                          onChange={(event) => updateCategory(categoryIndex, { slug: event.target.value })}
                          onBlur={(event) => {
                            const slug = slugify(event.target.value);
                            if (slug && slug !== event.target.value) updateCategory(categoryIndex, { slug });
                          }}
                        />
                        {category.id && <span className="block text-[9px] text-muted-foreground">Existing categories keep their slug.</span>}
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Group</span>
                        <input
                          className={inputClass}
                          value={category.groupKey ?? ""}
                          disabled={readOnly}
                          placeholder="Optional"
                          onChange={(event) => updateCategory(categoryIndex, { groupKey: event.target.value })}
                        />
                      </label>
                      <label className="flex items-end gap-2 pb-1.5">
                        <input
                          type="checkbox"
                          checked={category.isPublished}
                          disabled={readOnly}
                          onChange={(event) => updateCategory(categoryIndex, { isPublished: event.target.checked })}
                          className="h-3.5 w-3.5 accent-[#0078D7]"
                        />
                        <span className="text-[11px] font-semibold text-foreground">Published on the website</span>
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Category note</span>
                      <input
                        className={inputClass}
                        value={category.note ?? ""}
                        disabled={readOnly}
                        placeholder="Optional note shown under the category title"
                        onChange={(event) => updateCategory(categoryIndex, { note: event.target.value })}
                      />
                    </label>

                    <div className="space-y-2">
                      {category.items.map((item, itemIndex) => (
                        <div key={item.id ?? `${categoryIndex}-${itemIndex}`} className="rounded-lg border border-border bg-card/70 p-3 dark:border-white/8">
                          <div className="flex items-start gap-2">
                            <GripVertical className="mt-1.5 h-3.5 w-3.5 flex-shrink-0 text-muted-foreground/60" />
                            <div className="min-w-0 flex-1 space-y-2.5">
                              <div className="grid gap-2.5 md:grid-cols-[1fr_120px_100px]">
                                <label className="space-y-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Item name</span>
                                  <input
                                    className={inputClass}
                                    value={item.name}
                                    disabled={readOnly}
                                    placeholder="Deep Fried Chicken Wings"
                                    onChange={(event) => updateItem(categoryIndex, itemIndex, { name: event.target.value })}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Price ({currency})</span>
                                  <input
                                    className={inputClass}
                                    inputMode="decimal"
                                    value={item.priceText}
                                    disabled={readOnly}
                                    placeholder="0.00"
                                    onChange={(event) => updateItem(categoryIndex, itemIndex, { priceText: event.target.value })}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Item no.</span>
                                  <input
                                    className={inputClass}
                                    inputMode="numeric"
                                    value={item.itemNumberText}
                                    disabled={readOnly}
                                    placeholder="Optional"
                                    onChange={(event) => updateItem(categoryIndex, itemIndex, { itemNumberText: event.target.value })}
                                  />
                                </label>
                              </div>

                              <label className="block space-y-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Description</span>
                                <input
                                  className={inputClass}
                                  value={item.description ?? ""}
                                  disabled={readOnly}
                                  placeholder="Optional description"
                                  onChange={(event) => updateItem(categoryIndex, itemIndex, { description: event.target.value })}
                                />
                              </label>

                              <div className="grid gap-2.5 md:grid-cols-2">
                                <label className="space-y-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Options (comma separated)</span>
                                  <input
                                    className={inputClass}
                                    value={item.optionsText}
                                    disabled={readOnly}
                                    placeholder="Honey Garlic, Texas BBQ"
                                    onChange={(event) => updateItem(categoryIndex, itemIndex, { optionsText: event.target.value })}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tags (comma separated)</span>
                                  <input
                                    className={inputClass}
                                    value={item.tagsText}
                                    disabled={readOnly}
                                    placeholder="Spicy, Vegetarian"
                                    onChange={(event) => updateItem(categoryIndex, itemIndex, { tagsText: event.target.value })}
                                  />
                                </label>
                              </div>

                              <div className="flex flex-wrap items-center gap-4">
                                <label className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={item.isAvailable}
                                    disabled={readOnly}
                                    onChange={(event) => updateItem(categoryIndex, itemIndex, { isAvailable: event.target.checked })}
                                    className="h-3.5 w-3.5 accent-[#0078D7]"
                                  />
                                  <span className="text-[11px] text-foreground">Available</span>
                                </label>
                                <label className="flex items-center gap-2">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">ABV</span>
                                  <input
                                    className="w-16 rounded-lg border border-border bg-background/60 px-2 py-1 text-xs text-foreground focus:border-[#0078D7] focus:outline-none disabled:opacity-60"
                                    inputMode="decimal"
                                    value={item.abvText}
                                    disabled={readOnly}
                                    placeholder="—"
                                    onChange={(event) => updateItem(categoryIndex, itemIndex, { abvText: event.target.value })}
                                  />
                                </label>
                              </div>
                            </div>

                            {!readOnly && (
                              <div className="flex flex-col gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => moveItem(categoryIndex, itemIndex, -1)}
                                  disabled={itemIndex === 0}
                                  className="rounded-md p-1 text-muted-foreground hover:bg-muted/60 hover:text-foreground disabled:opacity-30"
                                  aria-label="Move item up"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveItem(categoryIndex, itemIndex, 1)}
                                  disabled={itemIndex === category.items.length - 1}
                                  className="rounded-md p-1 text-muted-foreground hover:bg-muted/60 hover:text-foreground disabled:opacity-30"
                                  aria-label="Move item down"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeItem(categoryIndex, itemIndex)}
                                  className="rounded-md p-1 text-muted-foreground hover:bg-red-400/15 hover:text-red-300"
                                  aria-label="Remove item"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}

                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => addItem(categoryIndex)}
                          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border px-2.5 py-1.5 text-[11px] font-bold text-muted-foreground hover:border-[#0078D7]/40 hover:text-foreground"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add item
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
