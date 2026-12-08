import { memo, useDeferredValue, useMemo } from 'react';
import { Camera, Minus, Pencil, Plus, Search, X } from 'lucide-react';
import type { CartItem, MenuCategory, MenuItem } from '../types/menu';
import {
  MENU_CATEGORIES,
  countByCategory,
  filterMenuItems,
  formatEgp,
} from '../utils/menuLogic';
import { DishImage } from './DishImage';

interface MenuSectionProps {
  items: MenuItem[];
  loading: boolean;
  error: string | null;
  selectedCategory: MenuCategory | 'All';
  onSelectCategory: (cat: MenuCategory | 'All') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cart: CartItem[];
  onAddToCart: (item: MenuItem) => void;
  onUpdateQty: (item: MenuItem, delta: number) => void;
  isAdmin: boolean;
  onEditItem: (item: MenuItem, focusField: 'price' | 'image') => void;
}

interface MenuCardProps {
  dish: MenuItem;
  qty: number;
  isAdmin: boolean;
  onAddToCart: (item: MenuItem) => void;
  onUpdateQty: (item: MenuItem, delta: number) => void;
  onEditItem: (item: MenuItem, focusField: 'price' | 'image') => void;
}

const MenuCard = memo(function MenuCard({
  dish,
  qty,
  isAdmin,
  onAddToCart,
  onUpdateQty,
  onEditItem,
}: MenuCardProps) {
  return (
    <article
      data-testid={`menu-card-${dish.id}`}
      className="cv-auto flex flex-col overflow-hidden rounded-xl border border-[#E5E3DC] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFECE6]">
        <DishImage
          src={dish.imageUrl}
          alt={dish.name}
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
        />
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="text-xs font-medium text-[#6B6A63]">
            {dish.category}
            {dish.isHighlight ? ' · Signature' : ''}
          </p>

          <h3
            dir="auto"
            className="mt-1.5 font-sans text-base font-semibold text-[#161614]"
          >
            {dish.name}
          </h3>

          <p
            dir="auto"
            className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#52514B]"
          >
            {dish.description}
          </p>
        </div>

        <div className="mt-5 border-t border-[#E5E3DC] pt-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px] font-semibold text-[#161614] tabular-nums">
              {formatEgp(dish.price)}
            </span>

            {qty > 0 ? (
              <div className="inline-flex items-center gap-1 rounded-lg border border-[#D4D1C7] bg-[#FAFAF8] p-0.5">
                <button
                  type="button"
                  onClick={() => onUpdateQty(dish, -1)}
                  aria-label={`Decrease quantity of ${dish.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[#161614] hover:bg-[#E5E3DC] cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[1.5rem] text-center text-xs font-semibold text-[#161614] tabular-nums">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateQty(dish, 1)}
                  aria-label={`Increase quantity of ${dish.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[#161614] hover:bg-[#E5E3DC] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onAddToCart(dish)}
                aria-label={`Add ${dish.name} to order`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F4E3D] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#173B2E] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            )}
          </div>

          {isAdmin && (
            <div className="mt-3 flex items-center gap-2 border-t border-dashed border-[#E5E3DC] pt-3">
              <button
                type="button"
                onClick={() => onEditItem(dish, 'price')}
                aria-label={`Edit price for ${dish.name}`}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#D4D1C7] bg-[#FAFAF8] px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:bg-[#F2F1ED] cursor-pointer"
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
                <span>Edit Price</span>
              </button>
              <button
                type="button"
                onClick={() => onEditItem(dish, 'image')}
                aria-label={`Change image for ${dish.name}`}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#D4D1C7] bg-[#FAFAF8] px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:bg-[#F2F1ED] cursor-pointer"
              >
                <Camera className="h-3 w-3" aria-hidden="true" />
                <span>Change Photo</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
});

export function MenuSection({
  items,
  loading,
  error,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  cart,
  onAddToCart,
  onUpdateQty,
  isAdmin,
  onEditItem,
}: MenuSectionProps) {
  const deferredQuery = useDeferredValue(searchQuery);

  const counts = useMemo(() => countByCategory(items), [items]);
  const filteredItems = useMemo(
    () => filterMenuItems(items, selectedCategory, deferredQuery),
    [items, selectedCategory, deferredQuery]
  );

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cart) {
      map.set(entry.item.id, entry.quantity);
    }
    return map;
  }, [cart]);

  return (
    <section id="menu" className="border-b border-[#E5E3DC] bg-[#FAFAF8]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-medium text-[#52514B]">
              Full Kitchen &amp; Café Catalog · {items.length} Items
            </p>
            <h2 className="font-display mt-1.5 text-2xl font-semibold tracking-tight text-[#161614] sm:text-3xl">
              Explore the Menu
            </h2>
          </div>

          <div className="relative w-full">
            <label htmlFor="menu-search" className="sr-only">
              Search dishes
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6A63]"
              aria-hidden="true"
            />
            <input
              id="menu-search"
              type="search"
              dir="auto"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search burgers, pasta, salmon..."
              className="w-full rounded-lg border border-[#D4D1C7] bg-white py-2.5 pl-10 pr-9 text-sm text-[#161614] placeholder:text-[#7A7870] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#6B6A63] hover:text-[#161614] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Bar */}
        <div
          role="tablist"
          aria-label="Menu categories"
          className="mt-7 flex items-center gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'All'}
            onClick={() => onSelectCategory('All')}
            className={`rounded-lg px-3 py-1.5 text-[10px] sm:px-3.5 sm:py-2 sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-[#1F4E3D] text-white'
                : 'bg-[#F2F1ED] text-[#46453F] hover:bg-[#E7E5DE] hover:text-[#161614]'
            }`}
          >
            All Dishes <span className="tabular-nums opacity-80">({counts.All})</span>
          </button>

          {MENU_CATEGORIES.map((category) => {
            const count = counts[category] ?? 0;
            if (count === 0) return null;
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectCategory(category)}
                className={`rounded-lg px-3 py-1.5 text-[10px] sm:px-3.5 sm:py-2 sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1F4E3D] text-white'
                    : 'bg-[#F2F1ED] text-[#46453F] hover:bg-[#E7E5DE] hover:text-[#161614]'
                }`}
              >
                {category}{' '}
                <span className="tabular-nums opacity-80">({count})</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-[#E5E3DC] bg-white"
              >
                <div className="aspect-[4/3] w-full animate-pulse bg-[#EFECE6]" />
                <div className="space-y-3 p-5">
                  <div className="h-3 w-24 animate-pulse rounded bg-[#EFECE6]" />
                  <div className="h-5 w-40 animate-pulse rounded bg-[#EFECE6]" />
                  <div className="h-10 w-full animate-pulse rounded bg-[#EFECE6]" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="mt-10 rounded-xl border border-[#E5E3DC] bg-[#F2F1ED] px-6 py-12 text-center">
            <p className="text-base font-semibold text-[#161614]">
              {searchQuery.trim()
                ? `No dishes match "${searchQuery.trim()}"`
                : 'No dishes available in this category'}
            </p>
            <p className="mt-1.5 text-sm text-[#52514B]">
              Try clearing your search or switching to another category.
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onSelectCategory('All');
              }}
              className="mt-4 rounded-lg bg-[#1F4E3D] px-4 py-2 text-xs font-medium text-white hover:bg-[#173B2E] cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div
            data-testid="menu-grid"
            className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filteredItems.map((dish) => (
              <MenuCard
                key={dish.id}
                dish={dish}
                qty={cartQtyMap.get(dish.id) ?? 0}
                isAdmin={isAdmin}
                onAddToCart={onAddToCart}
                onUpdateQty={onUpdateQty}
                onEditItem={onEditItem}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
