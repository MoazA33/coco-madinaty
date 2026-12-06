import { Minus, Plus } from 'lucide-react';
import type { CartItem, MenuItem } from '../types/menu';
import { formatEgp } from '../utils/menuLogic';
import { DishImage } from './DishImage';

interface HighlightsSectionProps {
  items: MenuItem[];
  cart: CartItem[];
  onAddToCart: (item: MenuItem) => void;
  onUpdateQty: (item: MenuItem, delta: number) => void;
}

export function HighlightsSection({
  items,
  cart,
  onAddToCart,
  onUpdateQty,
}: HighlightsSectionProps) {
  const highlights = items.filter((item) => item.isHighlight).slice(0, 3);
  if (highlights.length === 0) return null;

  const qtyById = new Map(cart.map((entry) => [entry.item.id, entry.quantity]));

  return (
    <section id="highlights" className="border-b border-[#E5E3DC] bg-[#F2F1ED]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-[#52514B]">
              Signature Selections · House Favorites
            </p>
            <h2 className="font-display mt-1.5 text-2xl font-semibold tracking-tight text-[#161614] sm:text-3xl">
              Menu &amp; Highlights
            </h2>
          </div>
          <a
            href="#menu"
            className="text-sm font-medium text-[#1F4E3D] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            View all {items.length} dishes
          </a>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {highlights.map((dish) => {
            const qty = qtyById.get(dish.id) ?? 0;
            return (
              <article
                key={dish.id}
                className="flex flex-col overflow-hidden rounded-xl border border-[#E5E3DC] bg-[#FAFAF8] transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFECE6]">
                  <DishImage
                    src={dish.imageUrl}
                    alt={dish.name}
                    className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                  />
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="text-xs font-medium text-[#52514B]">
                      {dish.category}
                    </p>
                    <h3
                      dir="auto"
                      className="mt-1.5 font-sans text-lg font-semibold text-[#161614]"
                    >
                      {dish.name}
                    </h3>
                    <p
                      dir="auto"
                      className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#52514B]"
                    >
                      {dish.description}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#E5E3DC] pt-4">
                    <span className="text-base font-semibold text-[#161614] tabular-nums">
                      {formatEgp(dish.price)}
                    </span>
                    {qty > 0 ? (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-[#D4D1C7] bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(dish, -1)}
                          aria-label={`Decrease quantity of ${dish.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#161614] hover:bg-[#EFECE6] cursor-pointer"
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
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#161614] hover:bg-[#EFECE6] cursor-pointer"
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
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
