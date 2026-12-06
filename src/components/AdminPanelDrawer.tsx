import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardList,
  Cloud,
  Crosshair,
  LogOut,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShieldBan,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  Tag,
  Percent,
} from 'lucide-react';
import type {
  MenuCategory,
  MenuItem,
  Offer,
  NewOfferInput,
  OrderReceipt,
  OrderStatus,
  PaymentStatus,
} from '../types/menu';
import { compressImageFileToDataUrl } from '../utils/imageUpload';
import { fetchWithCsrf } from '../utils/csrf';
import {
  MENU_CATEGORIES,
  formatEgp,
  formatPaymentMethodLabel,
  validateMenuItemInput,
} from '../utils/menuLogic';
import { DishImage } from './DishImage';

interface AdminPanelDrawerProps {
  open: boolean;
  onClose: () => void;
  adminToken: string;
  items: MenuItem[];
  offers: Offer[];
  editingItem: MenuItem | null;
  focusField: 'price' | 'image' | null;
  initialTab?: 'orders' | 'edit' | 'add' | 'offers';
  orderRefreshKey?: number;
  onSelectEditItem: (item: MenuItem | null) => void;
  onItemsUpdated: (items: MenuItem[]) => void;
  onOffersUpdated: (offers: Offer[]) => void;
  onLogout: () => void;
}

const DEFAULT_NEW_IMAGE = '/src/assets/images/dish_coco_burger_1795014901873.jpg';

const ORDER_STATUS_STYLES: Record<
  OrderStatus,
  { label: string; badgeClass: string }
> = {
  new: {
    label: 'New',
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  preparing: {
    label: 'Preparing',
    badgeClass: 'border-sky-300 bg-sky-50 text-sky-900',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'border-stone-300 bg-stone-100 text-stone-700',
  },
};

export function AdminPanelDrawer({
  open,
  onClose,
  adminToken,
  items,
  offers: initialOffers,
  editingItem,
  focusField,
  initialTab = 'orders',
  orderRefreshKey = 0,
  onSelectEditItem,
  onItemsUpdated,
  onOffersUpdated,
  onLogout,
}: AdminPanelDrawerProps) {
  const [tab, setTab] = useState<'orders' | 'edit' | 'add' | 'offers'>(initialTab);
  const [searchTerm, setSearchTerm] = useState('');

  // Orders state
  const [orders, setOrders] = useState<OrderReceipt[]>([]);
  const [blockedPhones, setBlockedPhones] = useState<string[]>([]);
  const [showBlockedList, setShowBlockedList] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Edit state
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<MenuCategory>('Burgers & Rolls');
  const [editPrice, setEditPrice] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editHighlight, setEditHighlight] = useState(false);

  // Add state
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<MenuCategory>('Burgers & Rolls');
  const [newPrice, setNewPrice] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newImageUrl, setNewImageUrl] = useState(DEFAULT_NEW_IMAGE);
  const [newHighlight, setNewHighlight] = useState(false);

  // Offers state
  const [offers, setOffers] = useState<Offer[]>(initialOffers);
  const [offerSearchTerm, setOfferSearchTerm] = useState('');
  const [editingOffer, setEditingOffer] = useState<Offer | null>(null);

  // Add/Edit offer state
  const [offerTitle, setOfferTitle] = useState('');
  const [offerDescription, setOfferDescription] = useState('');
  const [offerOriginalPrice, setOfferOriginalPrice] = useState('');
  const [offerOfferPrice, setOfferOfferPrice] = useState('');
  const [offerImageUrl, setOfferImageUrl] = useState(DEFAULT_NEW_IMAGE);
  const [offerCategory, setOfferCategory] = useState<MenuCategory | 'Special Offers'>('Special Offers');
  const [offerLinkedMenuItemId, setOfferLinkedMenuItemId] = useState('');
  const [offerIsActive, setOfferIsActive] = useState(true);
  const [offerSaving, setOfferSaving] = useState(false);

  const [saving, setSaving] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Sync offers when initialOffers changes
  useEffect(() => {
    setOffers(initialOffers);
  }, [initialOffers]);

  const prevEditingIdRef = useRef<string | null>(null);

  const authHeaders = useCallback(
    (withJson = false): HeadersInit => {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${adminToken}`,
      };
      if (withJson) {
        headers['Content-Type'] = 'application/json';
      }
      return headers;
    },
    [adminToken]
  );

  const fetchOrders = useCallback(async () => {
    if (!adminToken) return;
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const res = await fetch('/api/orders', {
        credentials: 'same-origin',
        headers: authHeaders(false),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load orders.');
      }
      setOrders(Array.isArray(data.orders) ? data.orders : []);
      setBlockedPhones(Array.isArray(data.blockedPhones) ? data.blockedPhones : []);
    } catch (err) {
      setOrdersError(
        err instanceof Error ? err.message : 'Unable to load orders right now.'
      );
    } finally {
      setOrdersLoading(false);
    }
  }, [adminToken, authHeaders, onLogout]);

  useEffect(() => {
    if (!open) return;
    fetchOrders();
  }, [open, orderRefreshKey, fetchOrders]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (editingItem) {
      setTab('edit');
      setEditName(editingItem.name);
      setEditCategory(editingItem.category);
      setEditPrice(String(editingItem.price));
      setEditDescription(editingItem.description);
      setEditImageUrl(editingItem.imageUrl);
      setEditHighlight(Boolean(editingItem.isHighlight));
      if (prevEditingIdRef.current !== editingItem.id) {
        setStatusMessage(null);
        prevEditingIdRef.current = editingItem.id;
      }
    } else {
      prevEditingIdRef.current = null;
      if (open) {
        setTab(initialTab);
      }
    }
  }, [editingItem, initialTab, open]);

  if (!open) return null;

  const filteredList = items.filter(
    (entry) =>
      entry.name.toLowerCase().includes(searchTerm.trim().toLowerCase()) ||
      entry.category.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const activeOrderCount = orders.filter((o) => {
    const st = o.status ?? 'new';
    return st === 'new' || st === 'preparing';
  }).length;

  const filteredOrders = orders.filter((o) => {
    if (orderStatusFilter === 'all') return true;
    return (o.status ?? 'new') === orderStatusFilter;
  });

  async function handleFileSelect(
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'edit' | 'add'
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusMessage(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      if (target === 'edit') {
        setEditImageUrl(dataUrl);
      } else {
        setNewImageUrl(dataUrl);
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to process image file.',
      });
    }
  }

  async function handleUpdateOrderStatus(orderNumber: string, status: OrderStatus) {
    setUpdatingOrderId(orderNumber);
    setOrdersError(null);
    try {
      const res = await fetchWithCsrf(
        `/api/orders/${encodeURIComponent(orderNumber)}`,
        {
          method: 'PATCH',
          headers: authHeaders(true),
          body: JSON.stringify({ status }),
        }
      );
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setOrdersError(data.error || 'Failed to update order status.');
        return;
      }
      setOrders(Array.isArray(data.orders) ? data.orders : []);
      if (isFirebaseAdmin && data.order) {
        void upsertOrderToFirestore(data.order).catch(() => undefined);
      }
    } catch {
      setOrdersError('Network error while updating order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleTogglePaymentStatus(
    orderNumber: string,
    currentPaymentStatus: PaymentStatus
  ) {
    const nextPaymentStatus: PaymentStatus =
      currentPaymentStatus === 'paid_to_shop'
        ? 'collect_on_arrival'
        : 'paid_to_shop';
    setUpdatingOrderId(orderNumber);
    setOrdersError(null);
    try {
      const res = await fetchWithCsrf(
        `/api/orders/${encodeURIComponent(orderNumber)}`,
        {
          method: 'PATCH',
          headers: authHeaders(true),
          body: JSON.stringify({ paymentStatus: nextPaymentStatus }),
        }
      );
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setOrdersError(data.error || 'Failed to update payment status.');
        return;
      }
      setOrders(Array.isArray(data.orders) ? data.orders : []);
      if (isFirebaseAdmin && data.order) {
        void upsertOrderToFirestore(data.order).catch(() => undefined);
      }
    } catch {
      setOrdersError('Network error while updating payment status.');
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleDeleteOrder(orderNumber: string) {
    setUpdatingOrderId(orderNumber);
    setOrdersError(null);
    try {
      const res = await fetchWithCsrf(
        `/api/orders/${encodeURIComponent(orderNumber)}`,
        {
          method: 'DELETE',
          headers: authHeaders(false),
        }
      );
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setOrdersError(data.error || 'Failed to delete order.');
        return;
      }
      setOrders(Array.isArray(data.orders) ? data.orders : []);
      if (isFirebaseAdmin) {
        void deleteOrderFromFirestore(orderNumber).catch(() => undefined);
      }
    } catch {
      setOrdersError('Network error while deleting order.');
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleBlockOrderPhone(order: OrderReceipt) {
    setUpdatingOrderId(order.orderNumber);
    setOrdersError(null);
    try {
      const res = await fetchWithCsrf('/api/admin/blocked-phones', {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          phone: order.customerPhone,
          orderNumber: order.orderNumber,
        }),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setOrdersError(data.error || 'Failed to block phone number.');
        return;
      }
      setBlockedPhones(Array.isArray(data.blockedPhones) ? data.blockedPhones : []);
      if (Array.isArray(data.orders)) {
        setOrders(data.orders);
      }
      if (isFirebaseAdmin) {
        void upsertBlockedPhoneToFirestore(
          order.customerPhone,
          `Cancelled order #${order.orderNumber}`
        ).catch(() => undefined);
        const updatedCancelled = Array.isArray(data.orders)
          ? (data.orders as OrderReceipt[]).find(
              (o) => o.orderNumber === order.orderNumber
            )
          : undefined;
        if (updatedCancelled) {
          void upsertOrderToFirestore(updatedCancelled).catch(() => undefined);
        }
      }
      setStatusMessage({
        type: 'success',
        text: `Blocked ${order.customerPhone} and cancelled fake order #${order.orderNumber}.`,
      });
    } catch {
      setOrdersError('Network error while blocking phone number.');
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleUnblockPhone(phone: string) {
    setOrdersError(null);
    try {
      const res = await fetchWithCsrf(
        `/api/admin/blocked-phones/${encodeURIComponent(phone)}`,
        {
          method: 'DELETE',
          headers: authHeaders(false),
        }
      );
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setOrdersError(data.error || 'Failed to unblock phone number.');
        return;
      }
      setBlockedPhones(Array.isArray(data.blockedPhones) ? data.blockedPhones : []);
      if (isFirebaseAdmin) {
        void deleteBlockedPhoneFromFirestore(phone).catch(() => undefined);
      }
    } catch {
      setOrdersError('Network error while unblocking phone number.');
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setStatusMessage(null);

    const check = validateMenuItemInput({
      name: editName,
      description: editDescription,
      price: editPrice,
      category: editCategory,
      imageUrl: editImageUrl,
      isHighlight: editHighlight,
    });

    if (!check.valid || !check.sanitized) {
      setStatusMessage({
        type: 'error',
        text: check.error || 'Please check the dish fields.',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetchWithCsrf(
        `/api/menu/${encodeURIComponent(editingItem.id)}`,
        {
          method: 'PATCH',
          headers: authHeaders(true),
          body: JSON.stringify(check.sanitized),
        }
      );
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({
          type: 'error',
          text: data.error || 'Failed to update product.',
        });
        return;
      }
      onItemsUpdated(data.items);
      onSelectEditItem(data.item);
      if (isFirebaseAdmin && data.item) {
        void upsertMenuItemToFirestore(data.item).catch(() => undefined);
      }
      setStatusMessage({
        type: 'success',
        text: `Updated "${data.item.name}" (${formatEgp(data.item.price)}).`,
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Network error while saving changes.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(item: MenuItem) {
    setStatusMessage(null);
    setSaving(true);
    try {
      const res = await fetchWithCsrf(
        `/api/menu/${encodeURIComponent(item.id)}`,
        {
          method: 'DELETE',
          headers: authHeaders(false),
        }
      );
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({
          type: 'error',
          text: data.error || 'Failed to remove dish.',
        });
        return;
      }
      onItemsUpdated(data.items);
      onSelectEditItem(null);
      if (isFirebaseAdmin) {
        void deleteMenuItemFromFirestore(item.id).catch(() => undefined);
      }
      setStatusMessage({
        type: 'success',
        text: `Removed "${item.name}" from the menu.`,
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Network error while removing product.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);

    const check = validateMenuItemInput({
      name: newName,
      description: newDescription,
      price: newPrice,
      category: newCategory,
      imageUrl: newImageUrl,
      isHighlight: newHighlight,
    });

    if (!check.valid || !check.sanitized) {
      setStatusMessage({
        type: 'error',
        text: check.error || 'Please fill in all product details.',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetchWithCsrf('/api/menu', {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify(check.sanitized),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({
          type: 'error',
          text: data.error || 'Failed to add product.',
        });
        return;
      }
      onItemsUpdated(data.items);
      if (isFirebaseAdmin && data.item) {
        void upsertMenuItemToFirestore(data.item).catch(() => undefined);
      }
      setNewName('');
      setNewPrice('');
      setNewDescription('');
      setNewHighlight(false);
      setStatusMessage({
        type: 'success',
        text: `Added "${data.item.name}" to ${data.item.category}.`,
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Network error while adding product.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConnectFirebaseSync() {
    setStatusMessage(null);
    setCloudSyncing(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        const [menuCount, orderCount, blockedCount] = await Promise.all([
          syncMenuItemsToFirestore(items),
          syncOrdersToFirestore(orders),
          syncBlockedPhonesToFirestore(blockedPhones),
        ]);
        setStatusMessage({
          type: 'success',
          text: `Connected to Firebase (${projectId}) and synced ${menuCount} dishes, ${orderCount} orders, ${blockedCount} blocked numbers.`,
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not complete Firebase Google Sign-In.',
      });
    } finally {
      setCloudSyncing(false);
    }
  }

  async function handleManualCloudSync() {
    setStatusMessage(null);
    setCloudSyncing(true);
    try {
      const [menuCount, orderCount, blockedCount] = await Promise.all([
        syncMenuItemsToFirestore(items),
        syncOrdersToFirestore(orders),
        syncBlockedPhonesToFirestore(blockedPhones),
      ]);
      setStatusMessage({
        type: 'success',
        text: `Synced ${menuCount} dishes, ${orderCount} orders, and ${blockedCount} blocked numbers to Firebase (${projectId}).`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Firebase sync failed.',
      });
    } finally {
      setCloudSyncing(false);
    }
  }

  // Offer handlers
  async function handleAddOffer(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);

    const origPrice = Number(offerOriginalPrice);
    const offPrice = Number(offerOfferPrice);

    if (!offerTitle.trim() || !offerDescription.trim() || !offerImageUrl.trim()) {
      setStatusMessage({ type: 'error', text: 'Please fill in all required fields.' });
      return;
    }
    if (!Number.isFinite(origPrice) || origPrice <= 0 || !Number.isFinite(offPrice) || offPrice <= 0) {
      setStatusMessage({ type: 'error', text: 'Prices must be positive numbers.' });
      return;
    }
    if (offPrice >= origPrice) {
      setStatusMessage({ type: 'error', text: 'Offer price must be lower than original price.' });
      return;
    }

    setOfferSaving(true);
    try {
      const res = await fetchWithCsrf('/api/admin/offers', {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          title: offerTitle.trim(),
          description: offerDescription.trim(),
          originalPrice: origPrice,
          offerPrice: offPrice,
          imageUrl: offerImageUrl.trim(),
          category: offerCategory,
          linkedMenuItemId: offerLinkedMenuItemId.trim() || undefined,
          isActive: offerIsActive,
        }),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data.error || 'Failed to create offer.' });
        return;
      }
      setOffers(data.offers);
      onOffersUpdated(data.offers);
      setOfferTitle('');
      setOfferDescription('');
      setOfferOriginalPrice('');
      setOfferOfferPrice('');
      setOfferImageUrl(DEFAULT_NEW_IMAGE);
      setOfferCategory('Special Offers');
      setOfferLinkedMenuItemId('');
      setOfferIsActive(true);
      setStatusMessage({ type: 'success', text: `Created offer "${data.offer.title}".` });
    } catch {
      setStatusMessage({ type: 'error', text: 'Network error while creating offer.' });
    } finally {
      setOfferSaving(false);
    }
  }

  function startEditOffer(offer: Offer) {
    setEditingOffer(offer);
    setOfferTitle(offer.title);
    setOfferDescription(offer.description);
    setOfferOriginalPrice(String(offer.originalPrice));
    setOfferOfferPrice(String(offer.offerPrice));
    setOfferImageUrl(offer.imageUrl);
    setOfferCategory(offer.category);
    setOfferLinkedMenuItemId(offer.linkedMenuItemId || '');
    setOfferIsActive(offer.isActive);
    setStatusMessage(null);
  }

  async function handleSaveOffer(e: React.FormEvent) {
    e.preventDefault();
    if (!editingOffer) return;
    setStatusMessage(null);

    const origPrice = Number(offerOriginalPrice);
    const offPrice = Number(offerOfferPrice);

    if (!offerTitle.trim() || !offerDescription.trim() || !offerImageUrl.trim()) {
      setStatusMessage({ type: 'error', text: 'Please fill in all required fields.' });
      return;
    }
    if (!Number.isFinite(origPrice) || origPrice <= 0 || !Number.isFinite(offPrice) || offPrice <= 0) {
      setStatusMessage({ type: 'error', text: 'Prices must be positive numbers.' });
      return;
    }
    if (offPrice >= origPrice) {
      setStatusMessage({ type: 'error', text: 'Offer price must be lower than original price.' });
      return;
    }

    setOfferSaving(true);
    try {
      const res = await fetchWithCsrf(`/api/admin/offers/${encodeURIComponent(editingOffer.id)}`, {
        method: 'PATCH',
        headers: authHeaders(true),
        body: JSON.stringify({
          title: offerTitle.trim(),
          description: offerDescription.trim(),
          originalPrice: origPrice,
          offerPrice: offPrice,
          imageUrl: offerImageUrl.trim(),
          category: offerCategory,
          linkedMenuItemId: offerLinkedMenuItemId.trim() || undefined,
          isActive: offerIsActive,
        }),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data.error || 'Failed to update offer.' });
        return;
      }
      setOffers(data.offers);
      onOffersUpdated(data.offers);
      setEditingOffer(null);
      setStatusMessage({ type: 'success', text: `Updated offer "${data.offer.title}".` });
    } catch {
      setStatusMessage({ type: 'error', text: 'Network error while updating offer.' });
    } finally {
      setOfferSaving(false);
    }
  }

  async function handleDeleteOffer(offer: Offer) {
    setStatusMessage(null);
    setOfferSaving(true);
    try {
      const res = await fetchWithCsrf(`/api/admin/offers/${encodeURIComponent(offer.id)}`, {
        method: 'DELETE',
        headers: authHeaders(false),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data.error || 'Failed to delete offer.' });
        return;
      }
      setOffers(data.offers);
      onOffersUpdated(data.offers);
      if (editingOffer?.id === offer.id) {
        setEditingOffer(null);
      }
      setStatusMessage({ type: 'success', text: `Deleted offer "${offer.title}".` });
    } catch {
      setStatusMessage({ type: 'error', text: 'Network error while deleting offer.' });
    } finally {
      setOfferSaving(false);
    }
  }

  // Extend handleFileSelect to handle offer images
  const originalHandleFileSelect = handleFileSelect;
  async function handleFileSelect(
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'edit' | 'add' | 'offer'
  ) {
    if (target === 'offer') {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setStatusMessage(null);
      try {
        const dataUrl = await compressImageFileToDataUrl(file);
        setOfferImageUrl(dataUrl);
      } catch (err) {
        setStatusMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to process image file.',
        });
      }
      return;
    }
    return originalHandleFileSelect(e, target);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Management Panel"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col bg-[#FAFAF8] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E5E3DC] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#161614]">
              Admin Panel
            </h2>
            <p className="text-xs text-[#52514B]">
              View customer orders, edit prices, or manage dishes
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLogout}
              aria-label="Lock Admin Mode"
              className="inline-flex items-center gap-1 rounded-md border border-[#D4D1C7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#52514B] hover:text-[#161614] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lock</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin Panel"
              className="rounded-lg p-1.5 text-[#52514B] hover:bg-[#EFECE6] hover:text-[#161614] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="border-b border-[#E5E3DC] px-6 py-3">
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#EFECE6] p-1">
            <button
              type="button"
              onClick={() => {
                setTab('orders');
                setStatusMessage(null);
                fetchOrders();
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                tab === 'orders'
                  ? 'bg-white text-[#161614] shadow-xs'
                  : 'text-[#52514B] hover:text-[#161614]'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Orders</span>
              {activeOrderCount > 0 && (
                <span className="rounded bg-[#1F4E3D] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                  {activeOrderCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('edit');
                setStatusMessage(null);
              }}
              className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                tab === 'edit'
                  ? 'bg-white text-[#161614] shadow-xs'
                  : 'text-[#52514B] hover:text-[#161614]'
              }`}
            >
              Edit Menu
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('add');
                setStatusMessage(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                tab === 'add'
                  ? 'bg-white text-[#161614] shadow-xs'
                  : 'text-[#52514B] hover:text-[#161614]'
              }`}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Dish</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('offers');
                setStatusMessage(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                tab === 'offers'
                  ? 'bg-white text-[#161614] shadow-xs'
                  : 'text-[#52514B] hover:text-[#161614]'
              }`}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Offers</span>
            </button>
          </div>
        </div>

        <div className="border-b border-[#E5E3DC] bg-[#F4F2EC] px-6 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-xs text-[#46453F]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#1F4E3D]" aria-hidden="true" />
              <span className="truncate font-medium">
                Admin Panel · Local Auth
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={fetchOrders}
                disabled={ordersLoading}
                aria-label="Refresh orders"
                className="inline-flex items-center gap-1 rounded-md border border-[#D4D1C7] bg-white px-2.5 py-1 text-xs font-medium text-[#161614] hover:bg-[#EFECE6] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${ordersLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {statusMessage && (
            <div
              role="status"
              className={`mb-4 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                statusMessage.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {statusMessage.type === 'success' && (
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {tab === 'orders' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: 'all', label: `All (${orders.length})` },
                      { key: 'new', label: 'New' },
                      { key: 'preparing', label: 'Preparing' },
                      { key: 'completed', label: 'Completed' },
                    ] as const
                  ).map((filterOption) => (
                    <button
                      key={filterOption.key}
                      type="button"
                      onClick={() => setOrderStatusFilter(filterOption.key)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        orderStatusFilter === filterOption.key
                          ? 'bg-[#1F4E3D] text-white'
                          : 'bg-[#EFECE6] text-[#46453F] hover:bg-[#E5E3DC]'
                      }`}
                    >
                      {filterOption.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {blockedPhones.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowBlockedList((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-800 hover:bg-red-100 cursor-pointer"
                    >
                      <ShieldBan className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Blocked ({blockedPhones.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={fetchOrders}
                    disabled={ordersLoading}
                    aria-label="Refresh orders"
                    className="inline-flex items-center gap-1 rounded-md border border-[#D4D1C7] bg-white px-2.5 py-1 text-xs font-medium text-[#161614] hover:bg-[#EFECE6] disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${ordersLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {showBlockedList && blockedPhones.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                  <p className="text-xs font-semibold text-red-900">
                    Blocked Fake / Prank Numbers
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {blockedPhones.map((phone) => (
                      <li
                        key={phone}
                        className="flex items-center justify-between gap-2 rounded-md bg-white px-2.5 py-1.5 text-xs border border-red-100"
                      >
                        <span className="font-medium text-[#161614] tabular-nums">
                          {phone}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUnblockPhone(phone)}
                          className="text-[11px] font-medium text-[#1F4E3D] hover:underline cursor-pointer"
                        >
                          Unblock
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {ordersError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                >
                  {ordersError}
                </p>
              )}

              {ordersLoading && orders.length === 0 ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-32 animate-pulse rounded-xl border border-[#E5E3DC] bg-white"
                    />
                  ))}
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="rounded-xl border border-[#E5E3DC] bg-white px-5 py-10 text-center">
                  <ClipboardList
                    className="mx-auto h-8 w-8 text-[#9B988E]"
                    strokeWidth={1.5}
                  />
                  <p className="mt-2.5 text-sm font-semibold text-[#161614]">
                    {orderStatusFilter === 'all'
                      ? 'No customer orders yet'
                      : `No ${orderStatusFilter} orders`}
                  </p>
                  <p className="mt-1 text-xs text-[#52514B]">
                    New delivery, takeaway, and dine-in orders will appear here automatically.
                  </p>
                </div>
              ) : (
                <ul data-testid="admin-orders-list" className="space-y-3.5">
                  {filteredOrders.map((order) => {
                    const statusKey: OrderStatus = order.status ?? 'new';
                    const badge = ORDER_STATUS_STYLES[statusKey];
                    const busy = updatingOrderId === order.orderNumber;
                    const createdLabel = (() => {
                      const dt = new Date(order.createdAt);
                      return Number.isNaN(dt.getTime())
                        ? order.createdAt
                        : dt.toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                    })();

                    return (
                      <li
                        key={order.orderNumber}
                        data-testid={`admin-order-${order.orderNumber}`}
                        className="rounded-xl border border-[#E5E3DC] bg-white p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[#161614] tabular-nums">
                                #{order.orderNumber}
                              </span>
                              <span
                                className={`rounded border px-2 py-0.5 text-[11px] font-medium ${badge.badgeClass}`}
                              >
                                {badge.label}
                              </span>
                              <span className="rounded bg-[#F2F1ED] px-2 py-0.5 text-[11px] font-medium capitalize text-[#46453F]">
                                {order.orderType}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#6B6A63] tabular-nums">
                              {createdLabel}
                            </p>
                          </div>

                          <span className="text-sm font-semibold text-[#161614] tabular-nums">
                            {formatEgp(order.subtotal)}
                          </span>
                        </div>

                        <div className="mt-3 space-y-1.5 border-t border-[#F2F1ED] pt-3 text-xs text-[#46453F]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span dir="auto" className="font-semibold text-[#161614]">
                              {order.customerName}
                            </span>
                            <a
                              href={`tel:${order.customerPhone.replace(/[^0-9+]/g, '')}`}
                              className="inline-flex items-center gap-1 font-medium text-[#1F4E3D] hover:underline tabular-nums"
                            >
                              <Phone className="h-3 w-3" aria-hidden="true" />
                              <span>{order.customerPhone}</span>
                            </a>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-medium">
                            {order.humanVerified && (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-900 border border-emerald-200">
                                Human Verified ✓
                              </span>
                            )}
                            {(order.priorCompletedCount ?? 0) > 0 ? (
                              <span className="rounded bg-[#F2F1ED] px-1.5 py-0.5 text-[#1F4E3D] border border-[#D4D1C7]">
                                Repeat Guest ({order.priorCompletedCount})
                              </span>
                            ) : statusKey !== 'completed' && statusKey !== 'cancelled' ? (
                              <span
                                className={`rounded px-1.5 py-0.5 border ${
                                  order.subtotal >= 800
                                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                                    : 'bg-stone-50 text-[#52514B] border-[#E5E3DC]'
                                }`}
                              >
                                {order.subtotal >= 800
                                  ? 'First-Time High Order · Quick Call Suggested'
                                  : 'First-Time Guest'}
                              </span>
                            ) : null}
                            {order.cancelledBy === 'customer' && (
                              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-700 border border-stone-300">
                                Cancelled by Customer
                              </span>
                            )}
                          </div>

                          {order.customerAddress && (
                            <div className="flex items-start gap-1.5 rounded-md bg-[#FAFAF8] px-2.5 py-1.5 text-xs text-[#161614]">
                              <MapPin
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F4E3D]"
                                aria-hidden="true"
                              />
                              <span dir="auto">{order.customerAddress}</span>
                            </div>
                          )}

                          {order.orderType === 'delivery' && order.locationLat && order.locationLng && order.mapsUrl && (
                            <div className="mt-2">
                              <a
                                href={order.mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#1F4E3D] bg-[#1F4E3D]/5 px-2.5 py-1.5 text-xs font-medium text-[#1F4E3D] hover:bg-[#1F4E3D]/10 cursor-pointer"
                              >
                                <Crosshair className="h-3 w-3" aria-hidden="true" />
                                <span>View on Google Maps</span>
                              </a>
                            </div>
                          )}

                          {order.notes && (
                            <p dir="auto" className="text-xs italic text-[#52514B]">
                              Note: {order.notes}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E5E3DC] bg-[#FAFAF8] px-2.5 py-1.5 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[#161614]">
                                {formatPaymentMethodLabel(order.paymentMethod)}
                              </span>
                              {order.handoverPin && (
                                <span className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#1F4E3D] border border-[#D4D1C7] tabular-nums">
                                  PIN: {order.handoverPin}
                                </span>
                              )}
                              {order.paymentNote && (
                                <span dir="auto" className="text-[#52514B]">
                                  · {order.paymentNote}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleTogglePaymentStatus(
                                  order.orderNumber,
                                  order.paymentStatus ?? 'collect_on_arrival'
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                                order.paymentStatus === 'paid_to_shop'
                                  ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                                  : 'bg-[#1F4E3D] text-white hover:bg-[#173B2E]'
                              }`}
                            >
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              <span>
                                {order.paymentStatus === 'paid_to_shop'
                                  ? 'Paid to Shop ✓'
                                  : 'Mark Paid to Shop'}
                              </span>
                            </button>
                          </div>
                        </div>

                        <ul className="mt-3 space-y-1 border-t border-[#F2F1ED] pt-2.5 text-xs">
                          {order.items.map((entry) => (
                            <li
                              key={`${order.orderNumber}-${entry.id}`}
                              className="flex items-center justify-between gap-2 text-[#161614]"
                            >
                              <span>
                                {entry.quantity}× {entry.name}
                              </span>
                              <span className="tabular-nums text-[#52514B]">
                                {formatEgp(entry.price * entry.quantity)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E5E3DC] pt-3">
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor={`status-${order.orderNumber}`}
                              className="text-xs font-medium text-[#52514B]"
                            >
                              Status:
                            </label>
                            <select
                              id={`status-${order.orderNumber}`}
                              aria-label={`Status for order ${order.orderNumber}`}
                              disabled={busy}
                              value={statusKey}
                              onChange={(e) =>
                                handleUpdateOrderStatus(
                                  order.orderNumber,
                                  e.target.value as OrderStatus
                                )
                              }
                              className="rounded-md border border-[#D4D1C7] bg-white px-2.5 py-1 text-xs font-medium text-[#161614] focus:border-[#1F4E3D] focus:outline-none"
                            >
                              <option value="new">New</option>
                              <option value="preparing">Preparing</option>
                              <option value="completed">Completed</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {statusKey !== 'completed' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleBlockOrderPhone(order)}
                                aria-label={`Block phone for order ${order.orderNumber}`}
                                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                              >
                                <ShieldBan className="h-3 w-3" aria-hidden="true" />
                                <span>Fake · Block</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteOrder(order.orderNumber)}
                              aria-label={`Delete order ${order.orderNumber}`}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : tab === 'add' ? (
            <form onSubmit={handleAddProduct} className="space-y-4">
              <div>
                <label
                  htmlFor="add-dish-name"
                  className="block text-xs font-medium text-[#46453F]"
                >
                  Dish Name
                </label>
                <input
                  id="add-dish-name"
                  type="text"
                  required
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Coco Signature Tiramisu"
                  className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-dish-category"
                    className="block text-xs font-medium text-[#46453F]"
                  >
                    Category
                  </label>
                  <select
                    id="add-dish-category"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as MenuCategory)}
                    className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                  >
                    {MENU_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="add-dish-price"
                    className="block text-xs font-medium text-[#46453F]"
                  >
                    Price (EGP)
                  </label>
                  <input
                    id="add-dish-price"
                    type="number"
                    step="0.01"
                    min="1"
                    max="100000"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="245.00"
                    className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] tabular-nums focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="add-dish-description"
                  className="block text-xs font-medium text-[#46453F]"
                >
                  Description
                </label>
                <textarea
                  id="add-dish-description"
                  rows={3}
                  required
                  maxLength={500}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Describe ingredients, preparation, and sides..."
                  className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                />
              </div>

              <div>
                <label
                  htmlFor="add-dish-image-url"
                  className="block text-xs font-medium text-[#46453F]"
                >
                  Dish Photo (Upload or Image URL)
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-[#E5E3DC] bg-[#EFECE6]">
                    <DishImage
                      src={newImageUrl}
                      alt={newName || 'Preview'}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    <input
                      id="add-dish-image-url"
                      type="text"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder="https://... or upload below"
                      className="w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-1.5 text-xs text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D4D1C7] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:bg-[#EFECE6]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload Photo File</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleFileSelect(e, 'add')}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#46453F]">
                <input
                  type="checkbox"
                  checked={newHighlight}
                  onChange={(e) => setNewHighlight(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D4D1C7] accent-[#1F4E3D]"
                />
                <span>Feature in Menu &amp; Highlights</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#1F4E3D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#173B2E] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Adding Product...' : 'Add Product to Menu'}
              </button>
            </form>
          ) : tab === 'offers' ? (
            <div className="space-y-4">
              {/* Add New Offer Form */}
              {!editingOffer && (
                <form onSubmit={handleAddOffer} className="space-y-4">
                  <h3 className="text-sm font-semibold text-[#161614]">Create New Offer</h3>

                  <div>
                    <label
                      htmlFor="offer-title"
                      className="block text-xs font-medium text-[#46453F]"
                    >
                      Offer Title
                    </label>
                    <input
                      id="offer-title"
                      type="text"
                      required
                      maxLength={100}
                      value={offerTitle}
                      onChange={(e) => setOfferTitle(e.target.value)}
                      placeholder="e.g. Coco Burger Combo - Save 15%"
                      className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="offer-description"
                      className="block text-xs font-medium text-[#46453F]"
                    >
                      Description
                    </label>
                    <textarea
                      id="offer-description"
                      rows={3}
                      required
                      maxLength={500}
                      value={offerDescription}
                      onChange={(e) => setOfferDescription(e.target.value)}
                      placeholder="Describe what's included in this offer..."
                      className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="offer-original-price"
                        className="block text-xs font-medium text-[#46453F]"
                      >
                        Original Price (EGP)
                      </label>
                      <input
                        id="offer-original-price"
                        type="number"
                        step="0.01"
                        min="1"
                        max="100000"
                        required
                        value={offerOriginalPrice}
                        onChange={(e) => setOfferOriginalPrice(e.target.value)}
                        placeholder="350.00"
                        className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] tabular-nums focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="offer-offer-price"
                        className="block text-xs font-medium text-[#46453F]"
                      >
                        Offer Price (EGP)
                      </label>
                      <input
                        id="offer-offer-price"
                        type="number"
                        step="0.01"
                        min="1"
                        max="100000"
                        required
                        value={offerOfferPrice}
                        onChange={(e) => setOfferOfferPrice(e.target.value)}
                        placeholder="299.00"
                        className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] tabular-nums focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="offer-image-url"
                      className="block text-xs font-medium text-[#46453F]"
                    >
                      Offer Image (Upload or Image URL)
                    </label>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-[#E5E3DC] bg-[#EFECE6]">
                        <DishImage
                          src={offerImageUrl}
                          alt={offerTitle || 'Preview'}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex-1 space-y-2">
                        <input
                          id="offer-image-url"
                          type="text"
                          value={offerImageUrl}
                          onChange={(e) => setOfferImageUrl(e.target.value)}
                          placeholder="https://... or upload below"
                          className="w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-1.5 text-xs text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                        />
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D4D1C7] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:bg-[#EFECE6]">
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Upload Photo File</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => handleFileSelect(e, 'offer')}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="offer-category"
                        className="block text-xs font-medium text-[#46453F]"
                      >
                        Category
                      </label>
                      <select
                        id="offer-category"
                        value={offerCategory}
                        onChange={(e) => setOfferCategory(e.target.value as MenuCategory | 'Special Offers')}
                        className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                      >
                        <option value="Special Offers">Special Offers</option>
                        {MENU_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="offer-linked-menu-item"
                        className="block text-xs font-medium text-[#46453F]"
                      >
                        Linked Menu Item ID (Optional)
                      </label>
                      <input
                        id="offer-linked-menu-item"
                        type="text"
                        maxLength={120}
                        value={offerLinkedMenuItemId}
                        onChange={(e) => setOfferLinkedMenuItemId(e.target.value)}
                        placeholder="e.g. coco-burger"
                        className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-[#46453F]">
                    <input
                      type="checkbox"
                      checked={offerIsActive}
                      onChange={(e) => setOfferIsActive(e.target.checked)}
                      className="h-4 w-4 rounded border-[#D4D1C7] accent-[#1F4E3D]"
                    />
                    <span>Active (visible to customers)</span>
                  </label>

                  <button
                    type="submit"
                    disabled={offerSaving}
                    className="w-full rounded-lg bg-[#1F4E3D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#173B2E] disabled:opacity-60 cursor-pointer"
                  >
                    {offerSaving ? 'Creating Offer...' : 'Create Offer'}
                  </button>
                </form>
              )}

              {/* Edit Offer Form */}
              {editingOffer && (
                <form onSubmit={handleSaveOffer} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-[#52514B]">
                      Editing: <strong className="text-[#161614]">{editingOffer.title}</strong>
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditingOffer(null)}
                      className="text-xs font-medium text-[#1F4E3D] hover:underline cursor-pointer"
                    >
                      Cancel editing
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-offer-title"
                      className="block text-xs font-medium text-[#46453F]"
                    >
                      Offer Title
                    </label>
                    <input
                      id="edit-offer-title"
                      type="text"
                      required
                      maxLength={100}
                      value={offerTitle}
                      onChange={(e) => setOfferTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="edit-offer-description"
                      className="block text-xs font-medium text-[#46453F]"
                    >
                      Description
                    </label>
                    <textarea
                      id="edit-offer-description"
                      rows={3}
                      required
                      maxLength={500}
                      value={offerDescription}
                      onChange={(e) => setOfferDescription(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="edit-offer-original-price"
                        className="block text-xs font-medium text-[#46453F]"
                      >
                        Original Price (EGP)
                      </label>
                      <input
                        id="edit-offer-original-price"
                        type="number"
                        step="0.01"
                        min="1"
                        max="100000"
                        required
                        value={offerOriginalPrice}
                        onChange={(e) => setOfferOriginalPrice(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm font-semibold text-[#161614] tabular-nums focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-offer-offer-price"
                        className="block text-xs font-medium text-[#46453F]"
                      >
                        Offer Price (EGP)
                      </label>
                      <input
                        id="edit-offer-offer-price"
                        type="number"
                        step="0.01"
                        min="1"
                        max="100000"
                        required
                        value={offerOfferPrice}
                        onChange={(e) => setOfferOfferPrice(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm font-semibold text-[#161614] tabular-nums focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-offer-image-url"
                      className="block text-xs font-medium text-[#46453F]"
                    >
                      Offer Image (Upload File or Paste URL)
                    </label>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-[#E5E3DC] bg-[#EFECE6]">
                        <DishImage
                          src={offerImageUrl}
                          alt={offerTitle}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex-1 space-y-2">
                        <input
                          id="edit-offer-image-url"
                          type="text"
                          value={offerImageUrl}
                          onChange={(e) => setOfferImageUrl(e.target.value)}
                          className="w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-1.5 text-xs text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                        />
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D4D1C7] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:bg-[#EFECE6]">
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Upload New Photo</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => handleFileSelect(e, 'offer')}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="edit-offer-category"
                        className="block text-xs font-medium text-[#46453F]"
                      >
                        Category
                      </label>
                      <select
                        id="edit-offer-category"
                        value={offerCategory}
                        onChange={(e) => setOfferCategory(e.target.value as MenuCategory | 'Special Offers')}
                        className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                      >
                        <option value="Special Offers">Special Offers</option>
                        {MENU_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="edit-offer-linked-menu-item"
                        className="block text-xs font-medium text-[#46453F]"
                      >
                        Linked Menu Item ID (Optional)
                      </label>
                      <input
                        id="edit-offer-linked-menu-item"
                        type="text"
                        maxLength={120}
                        value={offerLinkedMenuItemId}
                        onChange={(e) => setOfferLinkedMenuItemId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-[#46453F]">
                    <input
                      type="checkbox"
                      checked={offerIsActive}
                      onChange={(e) => setOfferIsActive(e.target.checked)}
                      className="h-4 w-4 rounded border-[#D4D1C7] accent-[#1F4E3D]"
                    />
                    <span>Active (visible to customers)</span>
                  </label>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={offerSaving}
                      className="flex-1 rounded-lg bg-[#1F4E3D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#173B2E] disabled:opacity-60 cursor-pointer"
                    >
                      {offerSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                    <button
                      type="button"
                      disabled={offerSaving}
                      onClick={() => handleDeleteOffer(editingOffer)}
                      aria-label={`Delete ${editingOffer.title}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Offers List */}
              <div className="border-t border-[#E5E3DC] pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-[#161614]">All Offers</h3>
                  <input
                    id="offer-search"
                    type="search"
                    value={offerSearchTerm}
                    onChange={(e) => setOfferSearchTerm(e.target.value)}
                    placeholder="Search offers..."
                    className="w-64 rounded-lg border border-[#D4D1C7] bg-white px-3 py-1.5 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                  />
                </div>

                <ul className="divide-y divide-[#E5E3DC] rounded-xl border border-[#E5E3DC] bg-white">
                  {offers
                    .filter((o) =>
                      o.title.toLowerCase().includes(offerSearchTerm.toLowerCase()) ||
                      o.category.toLowerCase().includes(offerSearchTerm.toLowerCase())
                    )
                    .map((offer) => (
                      <li key={offer.id}>
                        <div className="flex w-full items-center gap-3 px-3.5 py-2.5">
                          <div className="h-11 w-14 shrink-0 overflow-hidden rounded-md bg-[#EFECE6]">
                            <DishImage
                              src={offer.imageUrl}
                              alt={offer.title}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold text-[#161614]">
                                {offer.title}
                              </p>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  offer.isActive
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : 'bg-stone-100 text-stone-600 border border-stone-200'
                                }`}
                              >
                                {offer.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            <p className="text-xs text-[#52514B]">{offer.category}</p>
                          </div>
                          <div className="flex items-center gap-2 text-right">
                            <span className="text-xs font-semibold text-[#1F4E3D] tabular-nums">
                              {formatEgp(offer.offerPrice)}
                            </span>
                            <span className="text-[10px] text-[#9B988E] line-through">
                              {formatEgp(offer.originalPrice)}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditOffer(offer)}
                              className="text-xs font-medium text-[#1F4E3D] hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  {offers.length === 0 && (
                    <li className="px-4 py-8 text-center text-[#52514B]">
                      No offers yet. Create one above.
                    </li>
                  )}
                </ul>
              </div>
            </div>
          ) : editingItem ? (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#52514B]">
                  Editing: <strong className="text-[#161614]">{editingItem.name}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => onSelectEditItem(null)}
                  className="text-xs font-medium text-[#1F4E3D] hover:underline cursor-pointer"
                >
                  Choose another dish
                </button>
              </div>

              <div>
                <label
                  htmlFor="edit-dish-price"
                  className="block text-xs font-medium text-[#46453F]"
                >
                  Price (EGP)
                </label>
                <input
                  id="edit-dish-price"
                  type="number"
                  step="0.01"
                  min="1"
                  max="100000"
                  required
                  autoFocus={focusField === 'price'}
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm font-semibold text-[#161614] tabular-nums focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-dish-image-url"
                  className="block text-xs font-medium text-[#46453F]"
                >
                  Dish Photo (Upload File or Paste URL)
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-[#E5E3DC] bg-[#EFECE6]">
                    <DishImage
                      src={editImageUrl}
                      alt={editName}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    <input
                      id="edit-dish-image-url"
                      type="text"
                      autoFocus={focusField === 'image'}
                      value={editImageUrl}
                      onChange={(e) => setEditImageUrl(e.target.value)}
                      className="w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-1.5 text-xs text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D4D1C7] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:bg-[#EFECE6]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload New Photo</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleFileSelect(e, 'edit')}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-dish-name"
                    className="block text-xs font-medium text-[#46453F]"
                  >
                    Dish Name
                  </label>
                  <input
                    id="edit-dish-name"
                    type="text"
                    required
                    maxLength={100}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-dish-category"
                    className="block text-xs font-medium text-[#46453F]"
                  >
                    Category
                  </label>
                  <select
                    id="edit-dish-category"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as MenuCategory)}
                    className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                  >
                    {MENU_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-dish-description"
                  className="block text-xs font-medium text-[#46453F]"
                >
                  Description
                </label>
                <textarea
                  id="edit-dish-description"
                  rows={3}
                  required
                  maxLength={500}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#46453F]">
                <input
                  type="checkbox"
                  checked={editHighlight}
                  onChange={(e) => setEditHighlight(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D4D1C7] accent-[#1F4E3D]"
                />
                <span>Feature in Menu &amp; Highlights</span>
              </label>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-lg bg-[#1F4E3D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#173B2E] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleDeleteItem(editingItem)}
                  aria-label={`Delete ${editingItem.name}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="admin-item-search" className="sr-only">
                  Find dish to edit
                </label>
                <input
                  id="admin-item-search"
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search a dish to edit its price or photo..."
                  className="w-full rounded-lg border border-[#D4D1C7] bg-white px-3.5 py-2 text-sm text-[#161614] focus:border-[#1F4E3D] focus:outline-none focus:ring-1 focus:ring-[#1F4E3D]"
                />
              </div>

              <ul className="divide-y divide-[#E5E3DC] rounded-xl border border-[#E5E3DC] bg-white">
                {filteredList.map((dish) => (
                  <li key={dish.id}>
                    <button
                      type="button"
                      onClick={() => onSelectEditItem(dish)}
                      className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[#F2F1ED] cursor-pointer"
                    >
                      <div className="h-11 w-14 shrink-0 overflow-hidden rounded-md bg-[#EFECE6]">
                        <DishImage
                          src={dish.imageUrl}
                          alt={dish.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#161614]">
                          {dish.name}
                        </p>
                        <p className="text-xs text-[#52514B]">{dish.category}</p>
                      </div>
                      <span className="text-xs font-semibold text-[#161614] tabular-nums">
                        {formatEgp(dish.price)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
