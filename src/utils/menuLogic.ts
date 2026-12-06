import type {
  CartItem,
  MenuCategory,
  MenuItem,
  NewMenuItemInput,
  OrderType,
  PaymentMethod,
} from '../types/menu';

export const MENU_CATEGORIES: MenuCategory[] = [
  'Burgers & Rolls',
  'Chicken Mains',
  'Beef & Steaks',
  'Seafood Mains',
  'Pasta & Risotto',
  'Appetizers & Shareables',
  'Soups & Salads',
  'Sandwiches',
  'Kids & Classics',
  'Desserts',
  'Fresh Juices & Coffee',
  'Beverages',
];

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'cash',
  'pos_card',
  'instapay_direct',
];

export function formatPaymentMethodLabel(method?: PaymentMethod): string {
  switch (method) {
    case 'pos_card':
      return 'POS Card Machine on Arrival';
    case 'instapay_direct':
      return 'Direct InstaPay to Shop';
    case 'cash':
    default:
      return 'Cash on Arrival / Table';
  }
}

const SAFE_RASTER_DATA_URL_RE =
  /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function sanitizePlainText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u001F\u007F<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function isSafeIdentifier(value: string): boolean {
  return /^[a-z0-9-]{2,120}$/i.test(value);
}

export function isSafeImageUrl(rawUrl: string): boolean {
  const url = rawUrl.trim();
  if (!url || url.length > 2_000_000) return false;

  // Allow local bundled assets without path traversal
  if (url.startsWith('/src/assets/') || url.startsWith('/assets/')) {
    return !url.includes('..') && !url.includes('\\');
  }

  // Allow safe raster image data URLs only (never svg+xml or html)
  if (url.startsWith('data:')) {
    return SAFE_RASTER_DATA_URL_RE.test(url);
  }

  // Allow standard http/https URLs without embedded credentials
  if (url.length <= 2048) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return false;
      }
      if (parsed.username || parsed.password) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export function formatEgp(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `EGP ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function filterMenuItems(
  items: MenuItem[],
  selectedCategory: MenuCategory | 'All',
  searchQuery: string
): MenuItem[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    const matchesCategory =
      selectedCategory === 'All' || item.category === selectedCategory;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return (
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.description.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function countByCategory(items: MenuItem[]): Record<string, number> {
  const counts: Record<string, number> = { All: items.length };
  for (const cat of MENU_CATEGORIES) {
    counts[cat] = 0;
  }
  for (const item of items) {
    counts[item.category] = (counts[item.category] || 0) + 1;
  }
  return counts;
}

export function upsertCartItem(
  cart: CartItem[],
  item: MenuItem,
  delta: number
): CartItem[] {
  if (!Number.isFinite(delta) || delta === 0) return cart;
  const intDelta = Math.trunc(delta);
  if (intDelta === 0) return cart;

  const existingIndex = cart.findIndex((entry) => entry.item.id === item.id);
  if (existingIndex === -1) {
    if (intDelta <= 0) return cart;
    return [...cart, { item, quantity: Math.min(99, intDelta) }];
  }
  const nextQuantity = Math.min(99, cart[existingIndex].quantity + intDelta);
  if (nextQuantity <= 0) {
    return cart.filter((entry) => entry.item.id !== item.id);
  }
  return cart.map((entry, idx) =>
    idx === existingIndex ? { ...entry, quantity: nextQuantity } : entry
  );
}

export function reconcileCartWithMenu(
  rawEntries: unknown,
  catalog: MenuItem[]
): CartItem[] {
  if (!Array.isArray(rawEntries) || catalog.length === 0) return [];
  const catalogMap = new Map(catalog.map((m) => [m.id, m]));
  const merged = new Map<string, number>();

  for (const entry of rawEntries) {
    if (!entry || typeof entry !== 'object') continue;
    const maybeItem = (entry as { item?: { id?: unknown }; quantity?: unknown }).item;
    const id = typeof maybeItem?.id === 'string' ? maybeItem.id : '';
    if (!id || !catalogMap.has(id)) continue;
    const rawQty = Number((entry as { quantity?: unknown }).quantity);
    if (!Number.isFinite(rawQty) || rawQty < 1) continue;
    const clamped = Math.min(99, Math.floor(rawQty));
    merged.set(id, Math.min(99, (merged.get(id) ?? 0) + clamped));
  }

  const result: CartItem[] = [];
  for (const [id, quantity] of merged.entries()) {
    const item = catalogMap.get(id);
    if (item) {
      result.push({ item, quantity });
    }
  }
  return result;
}

export function calculateCartTotals(cart: CartItem[]): {
  itemCount: number;
  subtotal: number;
} {
  let itemCount = 0;
  let subtotal = 0;
  for (const entry of cart) {
    const qty = Number.isFinite(entry.quantity) ? Math.max(0, entry.quantity) : 0;
    const price = Number.isFinite(entry.item.price) ? Math.max(0, entry.item.price) : 0;
    itemCount += qty;
    subtotal += price * qty;
  }
  return {
    itemCount,
    subtotal: Math.round(subtotal * 100) / 100,
  };
}

export function validateMenuItemInput(input: NewMenuItemInput): {
  valid: boolean;
  error?: string;
  sanitized?: Omit<MenuItem, 'id'>;
} {
  const name = sanitizePlainText(String(input.name ?? ''), 100);
  const description = sanitizePlainText(String(input.description ?? ''), 500);
  const imageUrl = String(input.imageUrl ?? '').trim();
  const numericPrice =
    typeof input.price === 'number' ? input.price : Number(input.price);

  if (name.length < 2) {
    return { valid: false, error: 'Dish name must be at least 2 characters.' };
  }
  if (!Number.isFinite(numericPrice) || numericPrice <= 0 || numericPrice > 100000) {
    return {
      valid: false,
      error: 'Price must be a valid positive number up to 100,000.',
    };
  }
  if (!MENU_CATEGORIES.includes(input.category)) {
    return { valid: false, error: 'Please choose a valid menu category.' };
  }
  if (description.length < 4) {
    return {
      valid: false,
      error: 'Please enter a short description (at least 4 characters).',
    };
  }
  if (!imageUrl) {
    return {
      valid: false,
      error: 'Please provide an image URL or upload a dish photo.',
    };
  }
  if (!isSafeImageUrl(imageUrl)) {
    return {
      valid: false,
      error:
        'Please use a valid HTTPS/HTTP image URL, local asset path, or uploaded JPG/PNG/WEBP image.',
    };
  }

  return {
    valid: true,
    sanitized: {
      name,
      description,
      price: Math.round(numericPrice * 100) / 100,
      category: input.category,
      imageUrl,
      isHighlight: Boolean(input.isHighlight),
    },
  };
}

const FAKE_PLACEHOLDER_NAMES = new Set([
  'test',
  'testing',
  'fake',
  'asdf',
  'asdfg',
  'qwerty',
  'qwert',
  'zxcv',
  'none',
  'null',
  'undefined',
  'unknown',
  'anonymous',
  'anon',
  'admin',
  'user',
  'name',
  'aaa',
  'xxx',
  'yyy',
  'zzz',
  'تيست',
  'تجربة',
  'تجربه',
  'فشنك',
  'وهمي',
  'اسم',
  'لا يوجد',
  'ههه',
]);

const FAKE_SEQUENTIAL_CHUNKS = [
  '01234567',
  '12345678',
  '23456789',
  '98765432',
  '87654321',
  '76543210',
  '12341234',
  '11223344',
];

export function normalizePhoneNumber(rawPhone: string): string {
  const digits = String(rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0020') && digits.length >= 13) {
    return `0${digits.slice(4)}`;
  }
  if (digits.startsWith('20') && digits.length >= 11 && digits[2] === '1') {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith('202') && digits.length >= 10) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isPlausibleCustomerName(rawName: string): boolean {
  const name = sanitizePlainText(String(rawName ?? ''), 80);
  if (name.length < 2) return false;

  const letters = name.match(/\p{L}/gu) ?? [];
  if (letters.length < 2) return false;

  const lower = name.toLowerCase();
  if (FAKE_PLACEHOLDER_NAMES.has(lower)) return false;

  // Reject all words being identical placeholder or repeated single character (e.g., "aaaa", "هههه")
  const compactLetters = letters.join('').toLowerCase();
  if (new Set(compactLetters).size < 2) return false;
  if (/(.)\1{3,}/u.test(compactLetters)) return false;

  return true;
}

export function isPlausibleContactPhone(rawPhone: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = String(rawPhone ?? '').trim();
  if (!/^[0-9+\-\s()]{7,25}$/.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'Please enter a valid contact phone number.',
    };
  }

  const normalized = normalizePhoneNumber(trimmed);
  if (normalized.length < 8 || normalized.length > 15) {
    return {
      valid: false,
      normalized,
      error: 'Please enter a complete contact phone number (8–15 digits).',
    };
  }

  // Enforce standard 11-digit structure when number starts with Egyptian mobile prefix 01[0125]
  if (/^01[0125]/.test(normalized) && !/^01[0125]\d{8}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Egyptian mobile numbers must be 11 digits (e.g. 010/011/012/015...).',
    };
  }

  // Reject repeating single-digit, low-entropy, or sequential fake numbers
  const tailDigits = normalized.length >= 10 ? normalized.slice(-8) : normalized;
  if (new Set(tailDigits).size < 4 || new Set(normalized).size < 4) {
    return {
      valid: false,
      normalized,
      error: 'Please enter a real, reachable phone number (avoid repeated digits).',
    };
  }

  if (FAKE_SEQUENTIAL_CHUNKS.some((seq) => normalized.includes(seq))) {
    return {
      valid: false,
      normalized,
      error: 'Please enter your real phone number so we can confirm delivery.',
    };
  }

  return { valid: true, normalized };
}

export function isPlausibleDeliveryAddress(rawAddress: string): boolean {
  const address = sanitizePlainText(String(rawAddress ?? ''), 240);
  if (address.length < 8) return false;

  const lower = address.toLowerCase();
  if (FAKE_PLACEHOLDER_NAMES.has(lower)) return false;

  const letters = address.match(/\p{L}/gu) ?? [];
  if (letters.length < 3) return false;

  const words = address.split(/\s+/).filter((w) => w.length >= 1);
  if (words.length < 2) return false;

  if (/(.)\1{4,}/u.test(address.replace(/\s+/g, ''))) return false;
  return true;
}

export function validateOrderInput(input: {
  orderType?: OrderType;
  paymentMethod?: PaymentMethod;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;
  itemCount: number;
}): { valid: boolean; error?: string } {
  if (!Number.isFinite(input.itemCount) || input.itemCount <= 0) {
    return { valid: false, error: 'Your order bag is empty.' };
  }
  if (input.paymentMethod && !PAYMENT_METHODS.includes(input.paymentMethod)) {
    return { valid: false, error: 'Please choose a valid direct payment method.' };
  }
  if (!isPlausibleCustomerName(input.customerName)) {
    return {
      valid: false,
      error: 'Please enter your real full name (at least 2 letters).',
    };
  }

  const phoneCheck = isPlausibleContactPhone(input.customerPhone);
  if (!phoneCheck.valid) {
    return {
      valid: false,
      error: phoneCheck.error || 'Please enter a valid contact phone number.',
    };
  }

  if (
    input.orderType === 'delivery' &&
    !isPlausibleDeliveryAddress(String(input.customerAddress ?? ''))
  ) {
    return {
      valid: false,
      error:
        'Please enter a clear delivery address (area, building, or street — at least 2 words).',
    };
  }

  return { valid: true };
}
