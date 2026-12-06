import { useCallback, useEffect, useState } from 'react';
import { Lock, ShoppingBag } from 'lucide-react';
import { AdminPanelDrawer } from './components/AdminPanelDrawer';
import { AdminPasswordModal } from './components/AdminPasswordModal';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { HighlightsSection } from './components/HighlightsSection';
import { MenuSection } from './components/MenuSection';
import { ReviewsAndVisitSection } from './components/ReviewsAndVisitSection';
import type { CartItem, MenuCategory, MenuItem, Offer, OrderReceipt } from './types/menu';
import { trackFirebaseEvent } from './firebase';
import { fetchWithCsrf, getCsrfToken } from './utils/csrf';
import {
  calculateCartTotals,
  formatEgp,
  reconcileCartWithMenu,
  upsertCartItem,
} from './utils/menuLogic';

const CART_STORAGE_KEY = 'coco_madinaty_cart_v1';
const LAST_ORDER_STORAGE_KEY = 'coco_madinaty_last_order_v1';

function loadLastOrder(): OrderReceipt | null {
  try {
    const raw = localStorage.getItem(LAST_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OrderReceipt;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.orderNumber === 'string' &&
      Array.isArray(parsed.items)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<MenuCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [lastOrder, setLastOrder] = useState<OrderReceipt | null>(() => loadLastOrder());

  // Offers state
  const [offers, setOffers] = useState<Offer[]>([]);

  // Admin state
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<'orders' | 'edit' | 'add'>('orders');
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editFocusField, setEditFocusField] = useState<'price' | 'image' | null>(null);
  const [orderRefreshKey, setOrderRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Pre-warm CSRF cookie & token silently on startup
    void getCsrfToken().catch(() => undefined);

    async function loadMenu() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/menu');
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load menu.');
        }
        const loadedItems: MenuItem[] = Array.isArray(data.items) ? data.items : [];
        if (!cancelled) {
          setItems(loadedItems);
          trackFirebaseEvent('view_item_list', { item_count: loadedItems.length });
          try {
            const rawSaved = localStorage.getItem(CART_STORAGE_KEY);
            if (rawSaved) {
              const parsed = JSON.parse(rawSaved);
              setCart(reconcileCartWithMenu(parsed, loadedItems));
            }
          } catch {
            // Ignore malformed localStorage cart data
          } finally {
            setCartHydrated(true);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load menu items right now.'
          );
          setCartHydrated(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    loadMenu();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load active offers
  useEffect(() => {
    let cancelled = false;
    async function loadOffers() {
      try {
        const res = await fetch('/api/offers');
        const data = await res.json();
        if (!res.ok) {
          console.warn('Failed to load offers:', data.error);
          return;
        }
        if (!cancelled && Array.isArray(data.offers)) {
          setOffers(data.offers);
        }
      } catch {
        // Ignore offer loading errors
      }
    }
    loadOffers();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!cartHydrated) return;
    try {
      if (cart.length === 0) {
        localStorage.removeItem(CART_STORAGE_KEY);
      } else {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [cart, cartHydrated]);

  const { itemCount, subtotal } = calculateCartTotals(cart);
  const isAdmin = Boolean(adminToken);

  const handleAddToCart = useCallback((dish: MenuItem) => {
    setCart((prev) => upsertCartItem(prev, dish, 1));
    trackFirebaseEvent('add_to_cart', {
      item_id: dish.id,
      item_name: dish.name,
      price: dish.price,
      currency: 'EGP',
    });
  }, []);

  const handleUpdateQty = useCallback((dish: MenuItem, delta: number) => {
    setCart((prev) => upsertCartItem(prev, dish, delta));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleOrderPlaced = useCallback((receipt: OrderReceipt) => {
    setOrderRefreshKey((k) => k + 1);
    setLastOrder(receipt);
    if (receipt.status !== 'cancelled') {
      trackFirebaseEvent('purchase', {
        transaction_id: receipt.orderNumber,
        value: receipt.subtotal,
        currency: 'EGP',
        order_type: receipt.orderType,
      });
    }
    try {
      localStorage.setItem(LAST_ORDER_STORAGE_KEY, JSON.stringify(receipt));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleReorderLastMeal = useCallback(
    (order: OrderReceipt) => {
      const reconciled = reconcileCartWithMenu(
        order.items.map((entry) => ({
          item: { id: entry.id },
          quantity: entry.quantity,
        })),
        items
      );
      if (reconciled.length > 0) {
        setCart(reconciled);
      }
    },
    [items]
  );

  const handleAddOfferToCart = useCallback((offer: Offer) => {
    // Create a virtual MenuItem from the offer
    const offerItem: MenuItem = {
      id: offer.id,
      name: offer.title,
      description: offer.description,
      price: offer.offerPrice,
      category: offer.category,
      imageUrl: offer.imageUrl,
      isHighlight: true,
    };
    setCart((prev) => upsertCartItem(prev, offerItem, 1));
    trackFirebaseEvent('add_to_cart', {
      item_id: offer.id,
      item_name: offer.title,
      price: offer.offerPrice,
      currency: 'EGP',
    });
  }, []);

  const handleAdminButtonClick = useCallback(() => {
    if (isAdmin) {
      setEditingItem(null);
      setEditFocusField(null);
      setAdminInitialTab('orders');
      setAdminDrawerOpen(true);
    } else {
      setPasswordModalOpen(true);
    }
  }, [isAdmin]);

  const handleAdminVerified = useCallback((token: string) => {
    setAdminToken(token);
    setPasswordModalOpen(false);
    setAdminInitialTab('orders');
    setAdminDrawerOpen(true);
  }, []);

  const handleInlineEditItem = useCallback(
    (dish: MenuItem, focusField: 'price' | 'image') => {
      if (!isAdmin) return;
      setEditingItem(dish);
      setEditFocusField(focusField);
      setAdminInitialTab('edit');
      setAdminDrawerOpen(true);
    },
    [isAdmin]
  );

  const handleAdminLogout = useCallback(async () => {
    const token = adminToken;
    setAdminToken(null);
    setAdminDrawerOpen(false);
    setEditingItem(null);
    if (token) {
      try {
        await fetchWithCsrf('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network errors during logout cleanup
      }
    }
  }, [adminToken]);

  const handleItemsUpdated = useCallback((nextItems: MenuItem[]) => {
    setItems(nextItems);
    setCart((prevCart) =>
      prevCart
        .map((entry) => {
          const updated = nextItems.find((i) => i.id === entry.item.id);
          return updated ? { ...entry, item: updated } : null;
        })
        .filter((entry): entry is CartItem => entry !== null)
    );
  }, []);

  const showStickyCheckoutBar =
    itemCount > 0 && !cartOpen && !adminDrawerOpen && !passwordModalOpen;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-[#161614]">
      <Header cartCount={itemCount} onOpenCart={() => setCartOpen(true)} />

      <main className="flex-1">
        <HeroSection />

        <HighlightsSection
          items={items}
          cart={cart}
          onAddToCart={handleAddToCart}
          onUpdateQty={handleUpdateQty}
        />

        {/* Special Offers Section */}
        {offers.length > 0 && (
          <section id="offers" className="border-b border-[#E5E3DC] bg-[#F2F1ED]">
            <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-medium text-[#52514B]">
                    Limited-Time Deals · Exclusive Savings
                  </p>
                  <h2 className="font-display mt-1.5 text-2xl font-semibold tracking-tight text-[#161614] sm:text-3xl">
                    Special Offers
                  </h2>
                </div>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {offers.map((offer) => (
                  <article
                    key={offer.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-[#E5E3DC] bg-[#FAFAF8] transition-transform duration-200 hover:-translate-y-0.5 relative"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFECE6] relative">
                      <img
                        src={offer.imageUrl}
                        alt={offer.title}
                        className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                      />
                      <div className="absolute top-3 left-3">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1F4E3D] px-2.5 py-1 text-[11px] font-bold text-white">
                          SAVE
                        </span>
                      </div>
                      {offer.originalPrice > offer.offerPrice && (
                        <div className="absolute top-3 right-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[#1F4E3D] backdrop-blur-sm">
                            -{Math.round(((offer.originalPrice - offer.offerPrice) / offer.originalPrice) * 100)}%
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <p className="text-xs font-medium text-[#52514B]">
                          {offer.category}
                        </p>
                        <h3
                          dir="auto"
                          className="mt-1.5 font-sans text-lg font-semibold text-[#161614]"
                        >
                          {offer.title}
                        </h3>
                        <p
                          dir="auto"
                          className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#52514B]"
                        >
                          {offer.description}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#E5E3DC] pt-4">
                        <div className="flex flex-col items-start gap-1">
                          <span className="text-base font-semibold text-[#1F4E3D] tabular-nums">
                            {offer.offerPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP
                          </span>
                          <span className="text-xs text-[#9B988E] line-through">
                            {offer.originalPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddOfferToCart(offer)}
                          aria-label={`Add ${offer.title} to order`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F4E3D] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#173B2E] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>Add Offer</span>
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        <MenuSection
          items={items}
          loading={loading}
          error={error}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          cart={cart}
          onAddToCart={handleAddToCart}
          onUpdateQty={handleUpdateQty}
          isAdmin={isAdmin}
          onEditItem={handleInlineEditItem}
        />

        <ReviewsAndVisitSection />
      </main>

      <Footer isAdmin={isAdmin} onAdminClick={handleAdminButtonClick} />

      {showStickyCheckoutBar && (
        <div
          className="fixed bottom-4 inset-x-4 z-40 mx-auto max-w-xl"
          role="region"
          aria-label="Quick checkout bar"
        >
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between gap-3 rounded-xl bg-[#1F4E3D] px-3.5 py-3 text-left text-white shadow-xl ring-1 ring-white/15 transition-colors hover:bg-[#173B2E] cursor-pointer sm:px-4"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight tabular-nums">
                  {itemCount} {itemCount === 1 ? 'Dish' : 'Dishes'} ·{' '}
                  {formatEgp(subtotal)}
                </p>
                <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-white/85">
                  <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">Encrypted Checkout</span>
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#1F4E3D] sm:px-3.5">
              Review &amp; Order
            </span>
          </button>
        </div>
      )}

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={handleUpdateQty}
        onClearCart={handleClearCart}
        onOrderPlaced={handleOrderPlaced}
        lastOrder={lastOrder}
        onReorderLastMeal={handleReorderLastMeal}
      />

      <AdminPasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onVerified={handleAdminVerified}
      />

      {adminToken && (
        <AdminPanelDrawer
          open={adminDrawerOpen}
          onClose={() => setAdminDrawerOpen(false)}
          adminToken={adminToken}
          items={items}
          offers={offers}
          editingItem={editingItem}
          focusField={editFocusField}
          initialTab={adminInitialTab}
          orderRefreshKey={orderRefreshKey}
          onSelectEditItem={(item) => {
            setEditingItem(item);
            setEditFocusField(null);
          }}
          onItemsUpdated={handleItemsUpdated}
          onOffersUpdated={setOffers}
          onLogout={handleAdminLogout}
        />
      )}
    </div>
  );
}
