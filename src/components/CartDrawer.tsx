import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Lock,
  MapPin,
  Minus,
  Plus,
  RefreshCcw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  X,
  Locate,
} from 'lucide-react';
import type {
  CartItem,
  MenuItem,
  OrderReceipt,
  OrderType,
  PaymentMethod,
} from '../types/menu';
// import { trackFirebaseEvent } from '../firebase'; // Firebase tracking disabled for WhatsApp flow
import { fetchWithCsrf } from '../utils/csrf';
import {
  calculateCartTotals,
  formatEgp,
  formatPaymentMethodLabel,
  validateOrderInput,
} from '../utils/menuLogic';
import { DishImage } from './DishImage';
import { MapLocationPicker } from './MapLocationPicker';

const CUSTOMER_PROFILE_KEY = 'coco_madinaty_customer_v1';

interface SavedCustomerProfile {
  orderType?: OrderType;
  paymentMethod?: PaymentMethod;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
}

const CASH_PRESETS = [
  { label: 'Exact cash', value: 'Exact cash' },
  { label: 'EGP 200', value: 'Change for EGP 200' },
  { label: 'EGP 500', value: 'Change for EGP 500' },
  { label: 'EGP 1,000', value: 'Change for EGP 1,000' },
];

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQty: (item: MenuItem, delta: number) => void;
  onClearCart: () => void;
  onOrderPlaced?: (receipt: OrderReceipt) => void;
  lastOrder?: OrderReceipt | null;
  onReorderLastMeal?: (order: OrderReceipt) => void;
}

function loadSavedCustomerProfile(): SavedCustomerProfile {
  try {
    const raw = localStorage.getItem(CUSTOMER_PROFILE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedCustomerProfile;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function CartDrawer({
  open,
  onClose,
  cart,
  onUpdateQty,
  onClearCart,
  onOrderPlaced,
  lastOrder = null,
  onReorderLastMeal,
}: CartDrawerProps) {
  const [initialProfile] = useState<SavedCustomerProfile>(() =>
    loadSavedCustomerProfile()
  );
  const [orderType, setOrderType] = useState<OrderType>(
    initialProfile.orderType &&
      ['delivery', 'takeaway', 'dine-in'].includes(initialProfile.orderType)
      ? initialProfile.orderType
      : 'delivery'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    initialProfile.paymentMethod &&
      ['cash', 'pos_card', 'instapay_direct'].includes(initialProfile.paymentMethod)
      ? initialProfile.paymentMethod
      : 'cash'
  );
  const [paymentNote, setPaymentNote] = useState('');
  const [customerName, setCustomerName] = useState(
    typeof initialProfile.customerName === 'string'
      ? initialProfile.customerName
      : ''
  );
  const [customerPhone, setCustomerPhone] = useState(
    typeof initialProfile.customerPhone === 'string'
      ? initialProfile.customerPhone
      : ''
  );
  const [customerAddress, setCustomerAddress] = useState(
    typeof initialProfile.customerAddress === 'string'
      ? initialProfile.customerAddress
      : ''
  );
  const [hasSavedProfile, setHasSavedProfile] = useState(
    Boolean(initialProfile.customerName || initialProfile.customerPhone)
  );
  const [notes, setNotes] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [locationLat, setLocationLat] = useState<number | null>(null);
  const [locationLng, setLocationLng] = useState<number | null>(null);

  // Simplified order flow - WhatsApp only
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Customer self-cancel confirmation state (kept for future use)
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const handleCloseDrawer = useCallback(() => {
    setReceipt(null);
    setCopiedSummary(false);
    setStep('form');
    setConfirmingCancel(false);
    setCancelError(null);
    setError(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        handleCloseDrawer();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, handleCloseDrawer]);

  useEffect(() => {
    if (cart.length === 0 && step === 'confirm') {
      setStep('form');
    }
  }, [cart.length, step]);

  if (!open) return null;

  const { itemCount, subtotal } = calculateCartTotals(cart);

  function handleClearSavedProfile() {
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setHasSavedProfile(false);
    try {
      localStorage.removeItem(CUSTOMER_PROFILE_KEY);
    } catch {
      // Ignore storage failures
    }
  }

  function formatOrderSummary(): string {
    const orderTypeLabels: Record<OrderType, string> = {
      delivery: 'Delivery 📦',
      takeaway: 'Takeaway 🛍️',
      'dine-in': 'Dine-in 🍽️',
    };
    const paymentLabels: Record<PaymentMethod, string> = {
      cash: 'Cash on Arrival',
      pos_card: 'POS Card on Arrival',
      instapay_direct: 'InstaPay Direct to Shop',
    };

    const lines: string[] = [
      '🍽️ *New Order - Coco Restaurants Madinaty*',
      '',
      `📋 *Order Type:* ${orderTypeLabels[orderType]}`,
      `👤 *Customer:* ${customerName}`,
      `📞 *Phone:* ${customerPhone}`,
    ];

    if (customerAddress) {
      lines.push(`📍 *Address:* ${customerAddress}`);
    }

    lines.push(`💳 *Payment:* ${paymentLabels[paymentMethod]}`);
    if (paymentNote) {
      lines.push(`💬 *Payment Note:* ${paymentNote}`);
    }

    if (notes) {
      lines.push(`📝 *Special Requests:* ${notes}`);
    }

    lines.push('');
    lines.push('🛒 *Items:*');
    cart.forEach(({ item, quantity }) => {
      const itemTotal = item.price * quantity;
      lines.push(`  ${quantity}× ${item.name} - ${formatEgp(itemTotal)}`);
    });

    lines.push('');
    lines.push(`💰 *Total:* ${formatEgp(subtotal)}`);
    lines.push('');
    lines.push('📞 Call us: 01062503020');
    lines.push('✅ Order will be confirmed by phone');

    return lines.join('\n');
  }

  async function handleProceedToReview(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const check = validateOrderInput({
      orderType,
      paymentMethod,
      customerName,
      customerPhone,
      customerAddress,
      itemCount,
    });
    if (!check.valid) {
      setError(check.error || 'Please check your order details.');
      return;
    }

    // Save customer profile to localStorage
    try {
      localStorage.setItem(
        CUSTOMER_PROFILE_KEY,
        JSON.stringify({
          orderType,
          paymentMethod,
          customerName,
          customerPhone,
          customerAddress,
        })
      );
      setHasSavedProfile(true);
    } catch {
      // Ignore storage failures
    }

    // trackFirebaseEvent('begin_checkout', { // Disabled for WhatsApp flow
    //   value: subtotal,
    //   currency: 'EGP',
    //   item_count: itemCount,
    // });
    setStep('confirm');
  }

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      // First, get a fresh CSRF token
      const csrfRes = await fetch('/api/csrf-token', { credentials: 'same-origin' });
      const csrfData = await csrfRes.json();
      const csrfToken = csrfData.token;

      // Submit order to backend
      const mapsUrl = locationLat && locationLng
          ? `https://www.google.com/maps?q=${locationLat},${locationLng}`
          : undefined;
        const res = await fetch('/api/orders', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'x-csrf-token': csrfToken,
          },
          body: JSON.stringify({
            orderType,
            paymentMethod,
            paymentNote,
            customerName,
            customerPhone,
            customerAddress,
            notes,
            website: honeypot,
            locationLat,
            locationLng,
            mapsUrl,
            items: cart.map((entry) => ({
              id: entry.item.id,
              quantity: entry.quantity,
            })),
          }),
        });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Could not place order. Please try again.');
        return;
      }

      // Save customer profile to localStorage
      try {
        localStorage.setItem(
          CUSTOMER_PROFILE_KEY,
          JSON.stringify({
            orderType,
            paymentMethod,
            customerName: data.receipt?.customerName ?? customerName,
            customerPhone: data.receipt?.customerPhone ?? customerPhone,
            customerAddress: data.receipt?.customerAddress ?? customerAddress,
          })
        );
        setHasSavedProfile(true);
      } catch {
        // Ignore storage failures
      }

      setReceipt(data.receipt);
      setCopiedSummary(false);
      setConfirmingCancel(false);
      setCancelError(null);
      setStep('form');
      onClearCart();
      onOrderPlaced?.(data.receipt);
      setPaymentNote('');
      setNotes('');
    } catch {
      setError('Network error while submitting order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSelfCancelOrder() {
    if (!receipt || !receipt.cancelToken) return;
    setCancellingOrder(true);
    setCancelError(null);
    try {
      const res = await fetchWithCsrf(
        `/api/orders/${encodeURIComponent(receipt.orderNumber)}/cancel`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cancelToken: receipt.cancelToken }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setCancelError(
          data.error || 'Unable to cancel automatically. Please call 01062503020.'
        );
        return;
      }
      setReceipt((prev) =>
        prev
          ? {
              ...prev,
              status: 'cancelled',
              cancelledBy: 'customer',
            }
          : null
      );
      setConfirmingCancel(false);
      trackFirebaseEvent('order_cancelled_by_customer', {
        order_type: receipt.orderType,
      });
      if (data.order) {
        onOrderPlaced?.(data.order);
      }
    } catch {
      setCancelError('Network error while cancelling. Please call 01062503020.');
    } finally {
      setCancellingOrder(false);
    }
  }

  async function handleCopyReceipt() {
    if (!receipt) return;
    const lines = [
      `Coco Restaurants Madinaty — Order #${receipt.orderNumber}`,
      receipt.status === 'cancelled' ? 'Status: CANCELLED' : `Handover PIN: ${receipt.handoverPin ?? '----'}`,
      `Type: ${receipt.orderType}`,
      `Payment (Direct to Shop): ${formatPaymentMethodLabel(receipt.paymentMethod)}`,
      receipt.customerAddress ? `Address: ${receipt.customerAddress}` : null,
      ...receipt.items.map(
        (i) => `- ${i.quantity}x ${i.name}: ${formatEgp(i.price * i.quantity)}`
      ),
      `Total: ${formatEgp(receipt.subtotal)}`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Order Bag"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleCloseDrawer();
        }
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col bg-[#FAFAF8] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E5E3DC] px-6 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="h-5 w-5 text-[#1F4E3D]" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-[#161614]">
                Order Bag
              </h2>
              <span className="text-sm text-[#52514B] tabular-nums">
                ({itemCount})
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-[#1F4E3D]">
              <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Encrypted Order Channel · Verified Checkout</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Close order bag"
            className="rounded-lg p-1.5 text-[#52514B] hover:bg-[#EFECE6] hover:text-[#161614] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {receipt ? (
            <div className="rounded-xl border border-[#D4D1C7] bg-white p-6">
              {receipt.status === 'cancelled' ? (
                <>
                  <div className="flex items-center gap-2.5 text-amber-800">
                    <AlertCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
                    <h3 className="font-sans text-base font-semibold text-[#161614]">
                      Order #{receipt.orderNumber} Cancelled
                    </h3>
                  </div>
                  <p className="mt-2 text-sm text-[#52514B]">
                    No problem — your order was cancelled before kitchen preparation
                    started. You were not charged anything.
                  </p>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 text-[#1F4E3D]">
                    <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                    <h3 className="font-sans text-base font-semibold text-[#161614]">
                      Order #{receipt.orderNumber} Confirmed
                    </h3>
                  </div>
                  <p className="mt-2 text-sm text-[#52514B]">
                    Thank you, {receipt.customerName}. Your{' '}
                    {receipt.orderType === 'delivery'
                      ? 'delivery'
                      : receipt.orderType === 'dine-in'
                        ? 'dine-in'
                        : 'takeaway'}{' '}
                    order is now with the Coco Madinaty kitchen — no phone call
                    needed.
                  </p>
                </>
              )}

              {/* Direct-to-Shop Handover PIN & Encrypted Badge */}
              <div className="mt-4 rounded-lg border border-[#D4D1C7] bg-[#F2F1ED] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F4E3D]">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Pay Direct to Shop
                  </span>
                  {receipt.handoverPin && receipt.status !== 'cancelled' && (
                    <span className="rounded bg-white px-2 py-0.5 text-xs font-semibold text-[#161614] tabular-nums border border-[#D4D1C7]">
                      Handover PIN: {receipt.handoverPin}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-[#46453F]">
                  {formatPaymentMethodLabel(receipt.paymentMethod)}
                  {receipt.paymentNote ? ` · ${receipt.paymentNote}` : ''}
                </p>
                <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#1F4E3D]">
                  <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Encrypted Order Record (AES-256) · Zero Site Funds</span>
                </div>
              </div>

              {receipt.customerAddress && (
                <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#FAFAF8] border border-[#E5E3DC] px-3 py-2 text-xs text-[#46453F]">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F4E3D]"
                    aria-hidden="true"
                  />
                  <span dir="auto">{receipt.customerAddress}</span>
                </div>
              )}

              <div className="mt-4 space-y-2 border-t border-[#E5E3DC] pt-4 text-sm">
                {receipt.items.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="text-[#161614]">
                      {entry.quantity}× {entry.name}
                    </span>
                    <span className="font-medium text-[#161614] tabular-nums">
                      {formatEgp(entry.price * entry.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#E5E3DC] pt-4 text-base font-semibold text-[#161614]">
                <span>Total Due to Shop</span>
                <span className="tabular-nums">{formatEgp(receipt.subtotal)}</span>
              </div>

              <div className="mt-5 flex flex-col gap-2.5">
                {receipt.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={handleCopyReceipt}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#D4D1C7] bg-white px-4 py-2 text-xs font-medium text-[#161614] hover:bg-[#EFECE6] cursor-pointer"
                  >
                    {copiedSummary ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#1F4E3D]" aria-hidden="true" />
                        <span>Order Slip Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Order Slip &amp; PIN</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="w-full rounded-lg bg-[#1F4E3D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#173B2E] cursor-pointer"
                >
                  Back to Menu
                </button>

                {receipt.status !== 'cancelled' && receipt.cancelToken && (
                  <div className="border-t border-[#E5E3DC] pt-3">
                    {!confirmingCancel ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingCancel(true);
                          setCancelError(null);
                        }}
                        className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        Changed your mind? Cancel Order
                      </button>
                    ) : (
                      <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                        <p className="text-xs font-medium text-red-900">
                          Cancel Order #{receipt.orderNumber} before kitchen preparation?
                        </p>
                        {cancelError && (
                          <p role="alert" className="mt-1.5 text-[11px] font-medium text-red-700">
                            {cancelError}
                          </p>
                        )}
                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={cancellingOrder}
                            onClick={handleSelfCancelOrder}
                            className="flex-1 rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                          >
                            {cancellingOrder ? 'Cancelling...' : 'Yes, Cancel Order'}
                          </button>
                          <button
                            type="button"
                            disabled={cancellingOrder}
                            onClick={() => setConfirmingCancel(false)}
                            className="flex-1 rounded-md border border-[#D4D1C7] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:bg-[#EFECE6] cursor-pointer"
                          >
                            Keep Order
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <ShoppingBag className="h-10 w-10 text-[#9B988E]" strokeWidth={1.5} />
              <p className="mt-3 text-base font-semibold text-[#161614]">
                Your order bag is empty
              </p>
              <p className="mt-1 text-sm text-[#52514B]">
                Add dishes from the Coco Madinaty menu to place a delivery,
                takeaway, or dine-in order in seconds.
              </p>

              {lastOrder && onReorderLastMeal && (
                <div className="mt-6 w-full rounded-xl border border-[#D4D1C7] bg-white p-4 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1F4E3D]">
                      Previous Order #{lastOrder.orderNumber}
                    </span>
                    <span className="text-xs font-semibold text-[#161614] tabular-nums">
                      {formatEgp(lastOrder.subtotal)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#52514B]">
                    {lastOrder.items
                      .map((entry) => `${entry.quantity}× ${entry.name}`)
                      .join(', ')}
                  </p>
                  <button
                    type="button"
                    onClick={() => onReorderLastMeal(lastOrder)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1F4E3D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#173B2E] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reorder Last Meal in 1 Tap</span>
                  </button>
                </div>
              )}
            </div>
          ) : step === 'confirm' ? (
            <form
              id="verify-order-form"
              noValidate
              onSubmit={handleSubmitOrder}
              className="space-y-4"
            >
              <div className="rounded-xl border border-[#D4D1C7] bg-white p-5">
                <div className="flex items-center gap-2 text-[#1F4E3D]">
                  <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <h3 className="text-base font-semibold text-[#161614]">
                    Final Order Confirmation
                  </h3>
                </div>
                <p className="mt-1.5 text-xs text-[#52514B]">
                  Review your order below. When ready, press "Send to WhatsApp" to open
                  a chat with Coco Madinaty and send your order details.
                </p>

                <div className="mt-4 space-y-2 rounded-lg border border-[#E5E3DC] bg-[#FAFAF8] p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#52514B]">Order Type</span>
                    <span className="font-semibold capitalize text-[#161614]">
                      {orderType}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#52514B]">Guest</span>
                    <span dir="auto" className="font-semibold text-[#161614]">
                      {customerName} · {customerPhone}
                    </span>
                  </div>
                  {customerAddress && (
                    <div className="flex items-start justify-between gap-3">
                      <span className="shrink-0 text-[#52514B]">Address</span>
                      <span dir="auto" className="text-right font-medium text-[#161614]">
                        {customerAddress}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#52514B]">Payment</span>
                    <span className="font-medium text-[#161614]">
                      {formatPaymentMethodLabel(paymentMethod)}
                    </span>
                  </div>
                </div>

                <ul className="mt-4 space-y-1.5 border-t border-[#E5E3DC] pt-3 text-xs">
                  {cart.map(({ item, quantity }) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-[#161614]"
                    >
                      <span>
                        {quantity}× {item.name}
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatEgp(item.price * quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 rounded-xl border border-[#1F4E3D]/30 bg-[#F2F1ED] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#161614]">
                      Total
                    </span>
                    <span className="font-bold text-[#1F4E3D] tabular-nums">
                      {formatEgp(subtotal)}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-[#46453F]">
                    This will open WhatsApp with your order pre-filled. You can review
                    and send the message to 01062503020.
                  </p>
                </div>

                {error && (
                  <p role="alert" className="mt-3 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              {/* Order Type Toggle */}
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#EFECE6] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setOrderType('delivery');
                    setError(null);
                  }}
                  className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                    orderType === 'delivery'
                      ? 'bg-white text-[#161614] shadow-xs'
                      : 'text-[#52514B] hover:text-[#161614]'
                  }`}
                >
                  Delivery
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderType('takeaway');
                    setError(null);
                  }}
                  className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                    orderType === 'takeaway'
                      ? 'bg-white text-[#161614] shadow-xs'
                      : 'text-[#52514B] hover:text-[#161614]'
                  }`}
                >
                  Takeaway
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderType('dine-in');
                    setError(null);
                  }}
                  className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                    orderType === 'dine-in'
                      ? 'bg-white text-[#161614] shadow-xs'
                      : 'text-[#52514B] hover:text-[#161614]'
                  }`}
                >
                  Dine-in
                </button>
              </div>

              {/* Cart Items */}
              <ul className="divide-y divide-[#E5E3DC]">
                {cart.map(({ item, quantity }) => (
                  <li key={item.id} className="flex items-center gap-3.5 py-3.5">
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-[#EFECE6]">
                      <DishImage
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p dir="auto" className="truncate text-sm font-semibold text-[#161614]">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#52514B] tabular-nums">
                        {formatEgp(item.price)}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item, -1)}
                          aria-label={`Remove one ${item.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded border border-[#D4D1C7] bg-white text-[#161614] hover:bg-[#EFECE6] cursor-pointer"
                        >
                          {quantity === 1 ? (
                            <Trash2 className="h-3 w-3" />
                          ) : (
                            <Minus className="h-3 w-3" />
                          )}
                        </button>
                        <span className="min-w-[1.25rem] text-center text-xs font-semibold tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item, 1)}
                          aria-label={`Add one more ${item.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded border border-[#D4D1C7] bg-white text-[#161614] hover:bg-[#EFECE6] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-[#161614] tabular-nums">
                      {formatEgp(item.price * quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              {/* Customer Checkout Form */}
              <form
                id="checkout-form"
                noValidate
                onSubmit={handleProceedToReview}
                className="space-y-4 border-t border-[#E5E3DC] pt-5"
              >
                {/* Invisible anti-bot honeypot */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="order-website">Company Website</label>
                  <input
                    id="order-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#161614]">
                    Customer Details
                  </span>
                  {(hasSavedProfile ||
                    customerName ||
                    customerPhone ||
                    customerAddress) && (
                    <button
                      type="button"
                      onClick={handleClearSavedProfile}
                      className="text-[11px] font-medium text-[#52514B] underline-offset-2 hover:text-[#161614] hover:underline cursor-pointer"
                    >
                      Clear saved details
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="order-name"
                    className="block text-xs font-medium text-[#46453F]"
                  >
                    Your Name
                  </label>
                  <input
                    id="order-name"
                    type="text"
                    maxLength={80}
                    dir="auto"
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Karim Ahmed"
                    className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-phone"
                    className="block text-xs font-medium text-[#46453F]"
                  >
                    Phone Number
                  </label>
                  <input
                    id="order-phone"
                    type="tel"
                    maxLength={25}
                    autoComplete="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="e.g. 01062503020"
                    className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-address"
                    className="block text-xs font-medium text-[#46453F]"
                  >
                    {orderType === 'delivery'
                      ? 'Delivery Address'
                      : orderType === 'dine-in'
                        ? 'Address / Table Location (Optional)'
                        : 'Address (Optional)'}
                  </label>
                  <input
                    id="order-address"
                    type="text"
                    maxLength={240}
                    dir="auto"
                    autoComplete="street-address"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder={
                      orderType === 'delivery'
                        ? 'e.g. Madinaty B6, Group 63, Bldg 12, Apt 4'
                        : orderType === 'dine-in'
                          ? 'Table number or indoor/terrace section'
                          : 'Area or street (optional for pickup)'
                    }
                    className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                  />
                </div>

                {orderType === 'delivery' && (
                  <div className="mt-3">
                    <MapLocationPicker
                      onLocationChange={(lat, lng) => {
                        setLocationLat(lat);
                        setLocationLng(lng);
                      }}
                    />
                  </div>
                )}

                {/* Innovative Zero-Site-Funds Direct Payment Selector */}
                <div className="rounded-xl border border-[#E5E3DC] bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#161614]">
                      Pay Direct to Restaurant
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-[#F2F1ED] px-2 py-0.5 text-[10px] font-medium text-[#1F4E3D]">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      Zero Site Funds
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#52514B]">
                    No card numbers or payments are collected online. Choose how
                    you will pay Coco Madinaty directly:
                  </p>

                  <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      aria-pressed={paymentMethod === 'cash'}
                      className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                        paymentMethod === 'cash'
                          ? 'border-[#1F4E3D] bg-[#1F4E3D] text-white'
                          : 'border-[#D4D1C7] bg-[#FAFAF8] text-[#46453F] hover:bg-[#EFECE6]'
                      }`}
                    >
                      <Banknote className="h-4 w-4" aria-hidden="true" />
                      <span>Cash</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('pos_card')}
                      aria-pressed={paymentMethod === 'pos_card'}
                      className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                        paymentMethod === 'pos_card'
                          ? 'border-[#1F4E3D] bg-[#1F4E3D] text-white'
                          : 'border-[#D4D1C7] bg-[#FAFAF8] text-[#46453F] hover:bg-[#EFECE6]'
                      }`}
                    >
                      <CreditCard className="h-4 w-4" aria-hidden="true" />
                      <span>POS Card</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('instapay_direct')}
                      aria-pressed={paymentMethod === 'instapay_direct'}
                      className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                        paymentMethod === 'instapay_direct'
                          ? 'border-[#1F4E3D] bg-[#1F4E3D] text-white'
                          : 'border-[#D4D1C7] bg-[#FAFAF8] text-[#46453F] hover:bg-[#EFECE6]'
                      }`}
                    >
                      <Smartphone className="h-4 w-4" aria-hidden="true" />
                      <span>InstaPay</span>
                    </button>
                  </div>

                  {paymentMethod === 'cash' && (
                    <div className="mt-2.5">
                      <label
                        htmlFor="order-payment-note"
                        className="block text-[11px] font-medium text-[#52514B]"
                      >
                        Change Needed For (Optional)
                      </label>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {CASH_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setPaymentNote(preset.value)}
                            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              paymentNote === preset.value
                                ? 'border-[#1F4E3D] bg-[#1F4E3D]/10 text-[#1F4E3D]'
                                : 'border-[#D4D1C7] bg-[#FAFAF8] text-[#46453F] hover:bg-[#EFECE6]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <input
                        id="order-payment-note"
                        type="text"
                        maxLength={120}
                        dir="auto"
                        value={paymentNote}
                        onChange={(e) => setPaymentNote(e.target.value)}
                        placeholder="e.g. Change for EGP 500 or exact cash"
                        className="mt-2 w-full rounded-md border border-[#D4D1C7] bg-[#FAFAF8] px-2.5 py-1.5 text-xs text-[#161614] focus:border-[#1F4E3D] focus:outline-none"
                      />
                    </div>
                  )}

                  {paymentMethod === 'pos_card' && (
                    <p className="mt-2.5 text-[11px] text-[#46453F]">
                      Our courier or cashier will bring a portable Visa/Mastercard
                      POS machine — pay directly on arrival.
                    </p>
                  )}

                  {paymentMethod === 'instapay_direct' && (
                    <div className="mt-2.5 space-y-1.5">
                      <p className="text-[11px] text-[#46453F]">
                        Transfer directly to Coco Madinaty (
                        <span className="font-semibold tabular-nums">
                          01062503020
                        </span>
                        ) on confirmation or arrival — nothing is stored on the
                        site.
                      </p>
                      <input
                        id="order-payment-note"
                        type="text"
                        maxLength={120}
                        dir="auto"
                        value={paymentNote}
                        onChange={(e) => setPaymentNote(e.target.value)}
                        placeholder="Optional: InstaPay sender name or last 4 digits"
                        className="w-full rounded-md border border-[#D4D1C7] bg-[#FAFAF8] px-2.5 py-1.5 text-xs text-[#161614] focus:border-[#1F4E3D] focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="order-notes"
                    className="block text-xs font-medium text-[#46453F]"
                  >
                    Special Requests (Optional)
                  </label>
                  <input
                    id="order-notes"
                    type="text"
                    maxLength={300}
                    dir="auto"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      orderType === 'dine-in'
                        ? 'Allergies or seating preference'
                        : 'Extra sauce, ring bell, or pickup time'
                    }
                    className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>

        {!receipt && cart.length > 0 && (
          <div className="border-t border-[#E5E3DC] bg-white px-6 py-4">
            <div className="flex items-center justify-between text-base font-semibold text-[#161614]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatEgp(subtotal)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[#52514B]">
              <span>{formatPaymentMethodLabel(paymentMethod)}</span>
              <span className="inline-flex items-center gap-1 font-medium text-[#1F4E3D]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Encrypted
              </span>
            </div>
            {step === 'confirm' ? (
              <div className="mt-3.5 flex flex-col gap-2">
                <button
                  type="submit"
                  form="verify-order-form"
                  disabled={submitting}
                  className="w-full rounded-lg bg-[#1F4E3D] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#173B2E] disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'Sending Verified Order...'
                    : 'Confirm & Send Order'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setStep('form');
                    setError(null);
                  }}
                  className="w-full rounded-lg border border-[#D4D1C7] bg-white px-4 py-2 text-xs font-medium text-[#161614] hover:bg-[#EFECE6] cursor-pointer"
                >
                  Back to Edit Details
                </button>
              </div>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                className="mt-3.5 w-full rounded-lg bg-[#1F4E3D] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#173B2E] cursor-pointer"
              >
                Review & Send to WhatsApp
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
