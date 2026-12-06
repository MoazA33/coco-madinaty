import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { SEED_MENU_ITEMS } from './src/data/seedMenu';
import type {
  MenuItem,
  OrderReceipt,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  Offer,
  NewOfferInput,
} from './src/types/menu';
import {
  PAYMENT_METHODS,
  isSafeIdentifier,
  normalizePhoneNumber,
  sanitizePlainText,
  validateMenuItemInput,
  validateOrderInput,
} from './src/utils/menuLogic';
import {
  SlidingWindowRateLimiter,
  constantTimeStringEqual,
  createAdminToken,
  createCsrfToken,
  createOrderCancelToken,
  createOrderChallenge,
  decryptJsonPayload,
  deriveEncryptionKey,
  encryptJsonPayload,
  isSameOriginRequest,
  parseCookies,
  serializeCookie,
  verifyAdminToken,
  verifyCsrfToken,
  verifyOrderCancelToken,
  verifyOrderChallenge,
  verifyPasswordConstantTime,
} from './src/utils/security';

// Optional: Background notification services (non-blocking)
async function sendCallMeBotNotification(message: string): Promise<void> {
  const phone = process.env.CALLMEBOT_PHONE;
  const apiKey = process.env.CALLMEBOT_APIKEY;
  if (!phone || !apiKey) return;
  try {
    const cleanMessage = message.replace(/#/g, 'No.');
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(cleanMessage)}&apikey=${encodeURIComponent(apiKey)}`;
    await fetch(url, { method: 'GET' });
  } catch {
    // Ignore notification failures
  }
}

async function sendTelegramNotification(message: string): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return;
  try {
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'Markdown',
      }),
    });
  } catch {
    // Ignore notification failures
  }
}

function formatOrderNotification(receipt: OrderReceipt): string {
  const orderTypeLabels: Record<OrderType, string> = {
    delivery: '📦 Delivery',
    takeaway: '🛍️ Takeaway',
    'dine-in': '🍽️ Dine-in',
  };
  const paymentLabels: Record<PaymentMethod, string> = {
    cash: '💵 Cash on Arrival',
    pos_card: '💳 POS Card on Arrival',
    instapay_direct: '📱 InstaPay Direct to Shop',
  };

  const lines: string[] = [
    '🍽️ *New Order Received - Coco Restaurants Madinaty*',
    '',
    `📋 *Order #:* ${receipt.orderNumber}`,
    `📦 *Type:* ${orderTypeLabels[receipt.orderType]}`,
    `👤 *Customer:* ${receipt.customerName}`,
    `📞 *Phone:* ${receipt.customerPhone}`,
  ];

  if (receipt.customerAddress) {
    lines.push(`📍 *Address:* ${receipt.customerAddress}`);
  }

  lines.push(`💳 *Payment:* ${paymentLabels[receipt.paymentMethod]}`);
  if (receipt.paymentNote) {
    lines.push(`💬 *Payment Note:* ${receipt.paymentNote}`);
  }

  if (receipt.notes) {
    lines.push(`📝 *Special Requests:* ${receipt.notes}`);
  }

  lines.push('');
  lines.push('🛒 *Items:*');
  receipt.items.forEach((entry) => {
    const itemTotal = entry.price * entry.quantity;
    lines.push(`  ${entry.quantity}× ${entry.name} - EGP ${itemTotal.toFixed(2)}`);
  });

  lines.push('');
  lines.push(`💰 *Total:* EGP ${receipt.subtotal.toFixed(2)}`);
  lines.push('');
  lines.push(`🔐 *Handover PIN:* ${receipt.handoverPin ?? '----'}`);
  lines.push(`⏰ *Time:* ${new Date(receipt.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })}`);

  return lines.join('\n');
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const VALID_ORDER_TYPES: ReadonlySet<OrderType> = new Set([
  'delivery',
  'takeaway',
  'dine-in',
]);
const VALID_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'new',
  'preparing',
  'completed',
  'cancelled',
]);
const VALID_PAYMENT_METHODS: ReadonlySet<PaymentMethod> = new Set(PAYMENT_METHODS);
const VALID_PAYMENT_STATUSES: ReadonlySet<PaymentStatus> = new Set([
  'collect_on_arrival',
  'paid_to_shop',
]);

const ORDER_NUMBER_RE = /^CM-[A-Z0-9]{4,10}$/i;

export interface AppConfig {
  dataDir?: string;
  adminPassword?: string;
  sessionSecret?: string;
  encryptionKeySeed?: string;
  loginDelayMs?: number;
  disableRateLimit?: boolean;
}

function atomicWriteJson(targetPath: string, data: unknown): void {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, targetPath);
}

function isHttpsRequest(req: express.Request): boolean {
  // With app.set('trust proxy', 1), req.secure is correctly set from x-forwarded-proto
  if (req.secure) return true;
  // Fallback: check header directly (Railway sets x-forwarded-proto)
  const proto = req.header('x-forwarded-proto') || '';
  if (proto.split(',')[0].trim().toLowerCase() === 'https') return true;
  // Additional Railway-specific headers
  if (req.header('x-forwarded-ssl') === 'on') return true;
  if (req.header('cf-visitor')?.includes('"scheme":"https"')) return true;
  return false;
}

export function createApp(config: AppConfig = {}): express.Express {
  const dataDir = config.dataDir ?? path.resolve(__dirname, 'data');
  const menuFile = path.join(dataDir, 'menu.json');
  const ordersFile = path.join(dataDir, 'orders.json');
  const blockedPhonesFile = path.join(dataDir, 'blocked-phones.json');
  const offersFile = path.join(dataDir, 'offers.json');
  const adminPassword =
    config.adminPassword ?? (process.env.ADMIN_PASSWORD?.trim() || 'Coco@2026');
  const sessionSecret =
    config.sessionSecret ??
    (process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'));
  const encryptionKey = deriveEncryptionKey(
    config.encryptionKeySeed ??
      (process.env.DATA_ENCRYPTION_KEY || adminPassword)
  );
  const loginDelayMs = config.loginDelayMs ?? 250;

  const revokedJtis = new Set<string>();
  const usedChallengeNonces = new Set<string>();
  // Stricter rate limiters for sensitive endpoints
  const adminLoginLimiter = new SlidingWindowRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxAttempts: 5,
  });
  const loginFailureLimiter = new SlidingWindowRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxAttempts: 5,
  });
  const adminApiLimiter = new SlidingWindowRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    maxAttempts: 30, // stricter for admin endpoints
  });
  const orderLimiter = new SlidingWindowRateLimiter({
    windowMs: 5 * 60 * 1000, // 5 minutes
    maxAttempts: 8, // reduced from 12
  });
  const apiLimiter = new SlidingWindowRateLimiter({
    windowMs: 60 * 1000,
    maxAttempts: 100, // reduced from 120
  });

  function normalizeOrders(rawList: unknown[]): OrderReceipt[] {
    return rawList.map((entry) => {
      const order = (entry ?? {}) as Partial<OrderReceipt>;
      return {
        ...order,
        orderNumber: String(order.orderNumber ?? ''),
        orderType: VALID_ORDER_TYPES.has(order.orderType as OrderType)
          ? (order.orderType as OrderType)
          : 'takeaway',
        status: VALID_ORDER_STATUSES.has(order.status as OrderStatus)
          ? (order.status as OrderStatus)
          : 'new',
        paymentMethod: VALID_PAYMENT_METHODS.has(order.paymentMethod as PaymentMethod)
          ? (order.paymentMethod as PaymentMethod)
          : 'cash',
        paymentStatus: VALID_PAYMENT_STATUSES.has(order.paymentStatus as PaymentStatus)
          ? (order.paymentStatus as PaymentStatus)
          : 'collect_on_arrival',
        customerName: String(order.customerName ?? ''),
        customerPhone: String(order.customerPhone ?? ''),
        items: Array.isArray(order.items) ? order.items : [],
        subtotal: Number(order.subtotal ?? 0),
        createdAt: String(order.createdAt ?? new Date().toISOString()),
      };
    });
  }

  function ensureDataFiles(): void {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    if (!fs.existsSync(menuFile)) {
      atomicWriteJson(menuFile, SEED_MENU_ITEMS);
    }
    if (!fs.existsSync(ordersFile)) {
      atomicWriteJson(ordersFile, encryptJsonPayload([], encryptionKey));
    }
    if (!fs.existsSync(blockedPhonesFile)) {
      atomicWriteJson(blockedPhonesFile, encryptJsonPayload([], encryptionKey));
    }
    if (!fs.existsSync(offersFile)) {
      atomicWriteJson(offersFile, []);
    }
  }

  function loadMenuFromDisk(): MenuItem[] {
    ensureDataFiles();
    try {
      const raw = fs.readFileSync(menuFile, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch {
      // Fall back to seed data if file is corrupted
    }
    atomicWriteJson(menuFile, SEED_MENU_ITEMS);
    return [...SEED_MENU_ITEMS];
  }

  function loadOrdersFromDisk(): OrderReceipt[] {
    ensureDataFiles();
    try {
      const raw = fs.readFileSync(ordersFile, 'utf-8');
      const parsed = JSON.parse(raw);

      // Encrypted AES-256-GCM envelope
      const decrypted = decryptJsonPayload<unknown[]>(parsed, encryptionKey);
      if (Array.isArray(decrypted)) {
        return normalizeOrders(decrypted);
      }

      // Upgrade legacy plaintext array to encrypted at rest automatically
      if (Array.isArray(parsed)) {
        const normalized = normalizeOrders(parsed);
        atomicWriteJson(ordersFile, encryptJsonPayload(normalized, encryptionKey));
        return normalized;
      }
    } catch {
      // Fall back safely
    }
    return [];
  }

  function loadBlockedPhonesFromDisk(): string[] {
    ensureDataFiles();
    try {
      const raw = fs.readFileSync(blockedPhonesFile, 'utf-8');
      const parsed = JSON.parse(raw);
      const decrypted = decryptJsonPayload<unknown[]>(parsed, encryptionKey);
      if (Array.isArray(decrypted)) {
        return Array.from(
          new Set(
            decrypted
              .map((p) => normalizePhoneNumber(String(p ?? '')))
              .filter((p) => p.length >= 7)
          )
        );
      }
    } catch {
      // Ignore corrupt blocked list safely
    }
    return [];
  }

  function loadOffersFromDisk(): Offer[] {
    ensureDataFiles();
    try {
      const raw = fs.readFileSync(offersFile, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((o) => ({
          ...o,
          isActive: o.isActive ?? true,
        })) as Offer[];
      }
    } catch {
      // Fall back to empty
    }
    return [];
  }

  let cachedMenu: MenuItem[] = loadMenuFromDisk();
  let cachedOrders: OrderReceipt[] = loadOrdersFromDisk();
  let cachedBlockedPhones: string[] = loadBlockedPhonesFromDisk();
  let cachedOffers: Offer[] = loadOffersFromDisk();

  function saveMenu(items: MenuItem[]): void {
    cachedMenu = items;
    atomicWriteJson(menuFile, items);
  }

  function saveOrders(orders: OrderReceipt[]): void {
    cachedOrders = orders;
    atomicWriteJson(ordersFile, encryptJsonPayload(orders, encryptionKey));
  }

  function saveBlockedPhones(phones: string[]): void {
    cachedBlockedPhones = phones;
    atomicWriteJson(blockedPhonesFile, encryptJsonPayload(phones, encryptionKey));
  }

  function saveOffers(offers: Offer[]): void {
    cachedOffers = offers;
    atomicWriteJson(offersFile, offers);
  }

  function getClientIp(req: express.Request): string {
    return String(req.ip || req.socket.remoteAddress || 'unknown');
  }

  function extractAdminToken(req: express.Request): string {
    const auth = req.header('authorization') || '';
    if (auth.toLowerCase().startsWith('bearer ')) {
      return auth.slice(7).trim();
    }
    const cookies = parseCookies(req.header('cookie'));
    return cookies.coco_admin_session || '';
  }

  function requireAdmin(
    req: express.Request,
    res: express.Response
  ): { ok: true; jti: string } | { ok: false } {
    const token = extractAdminToken(req);
    const verified = verifyAdminToken(token, sessionSecret, revokedJtis);
    if (!verified.valid || !verified.jti) {
      res.status(401).json({
        error: 'Unauthorized or expired admin session. Please unlock Admin Mode again.',
      });
      return { ok: false };
    }
    return { ok: true, jti: verified.jti };
  }

  function requireCsrf(req: express.Request, res: express.Response): boolean {
    // Check same-origin
    const sameOrigin = isSameOriginRequest({
      origin: req.header('origin'),
      referer: req.header('referer'),
      host: req.header('host'),
      secFetchSite: req.header('sec-fetch-site'),
    });
    if (!sameOrigin) {
      res.status(403).json({
        error: 'Cross-site request blocked by CSRF protection.',
      });
      return false;
    }

    // Check header token (primary validation)
    const headerToken = (req.header('x-csrf-token') || '').trim();
    if (!headerToken) {
      res.status(403).json({
        error: 'Missing CSRF security token in request header. Please refresh and try again.',
      });
      return false;
    }
    if (!verifyCsrfToken(headerToken, sessionSecret)) {
      res.status(403).json({
        error: 'Invalid or expired CSRF security token. Please refresh and try again.',
      });
      return false;
    }

    // Verify cookie matches header (double-submit pattern)
    const cookies = parseCookies(req.header('cookie'));
    if (!cookies.coco_csrf) {
      // Cookie might not be sent due to SameSite/Secure - allow header-only in production if valid
      // This handles cases where cookie is blocked by browser but header is valid
      console.warn('[CSRF] Cookie not present, but header token is valid');
    } else if (!constantTimeStringEqual(cookies.coco_csrf, headerToken)) {
      res.status(403).json({
        error: 'CSRF cookie mismatch. Please refresh the page.',
      });
      return false;
    }

    return true;
  }

  function issueCsrfCookie(req: express.Request, res: express.Response): string {
    const csrfToken = createCsrfToken(sessionSecret);
    // req.secure is correctly set due to app.set('trust proxy', 1).
    const httpsActive = isHttpsRequest(req);
    // SameSite=lax is correct since frontend and backend share the same domain on Railway.
    // Use secure: true in production (behind HTTPS proxy).
    const isProduction = process.env.NODE_ENV === 'production';
    res.append(
      'Set-Cookie',
      serializeCookie('coco_csrf', csrfToken, {
        httpOnly: false, // Must be false so JS can read it for X-CSRF-Token header
        secure: httpsActive || isProduction,
        sameSite: 'lax',
        path: '/',
        maxAgeSeconds: 12 * 60 * 60,
      })
    );
    return csrfToken;
  }

  function generateUniqueOrderNumber(existingOrders: OrderReceipt[]): string {
    const existingSet = new Set(existingOrders.map((o) => o.orderNumber));
    for (let attempt = 0; attempt < 15; attempt++) {
      const num = crypto.randomInt(1000, 10000);
      const code = `CM-${num}`;
      if (!existingSet.has(code)) {
        return code;
      }
    }
    return `CM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  }

  const app = express();
  app.disable('x-powered-by');
  // Trust first proxy (Railway). Required for req.secure, req.ip, and x-forwarded-proto to work correctly.
  app.set('trust proxy', 1);

  // Request/response timeouts prevent hung sockets
  app.use((req, res, next) => {
    req.setTimeout(15_000);
    res.setTimeout(15_000);
    next();
  });

  // NO HTTP->HTTPS redirect: Railway handles TLS termination at the edge.
  // The proxy sets x-forwarded-proto; we respect it via isHttpsRequest().

  // Security & TLS headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (isHttpsRequest(req)) {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains'
      );
    }
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "img-src 'self' data: https: https://*.tile.openstreetmap.org",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
          "font-src 'self' https://fonts.gstatic.com",
          "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.googletagmanager.com https://unpkg.com",
          "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://www.google-analytics.com https://analytics.google.com https://nominatim.openstreetmap.org",
          "frame-src 'self' https://coco-restaurants-madinaty.firebaseapp.com https://accounts.google.com",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join('; ')
      );
    } else {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' data: https: https://*.tile.openstreetmap.org; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com; font-src 'self' https://fonts.gstatic.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
      );
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  // General API rate limit + no-store for sensitive endpoints
  app.use('/api', (req, res, next) => {
    if (!config.disableRateLimit) {
      const ip = getClientIp(req);
      // Apply stricter rate limiting for admin endpoints
      const isAdminPath = req.path.startsWith('/admin');
      const limiter = isAdminPath ? adminApiLimiter : apiLimiter;
      const rate = limiter.record(ip);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        res.status(429).json({
          error: `Too many requests. Please wait ${rate.retryAfterSeconds} seconds.`,
        });
        return;
      }
    }
    if (
      req.path.startsWith('/admin') ||
      req.path.startsWith('/orders') ||
      req.path === '/csrf-token' ||
      req.path === '/order-challenge'
    ) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // Public: Issue CSRF token & SameSite=Lax cookie
  app.get('/api/csrf-token', (req, res) => {
    const csrfToken = issueCsrfCookie(req, res);
    res.json({ csrfToken, encryptedStorage: true, tlsActive: isHttpsRequest(req) });
  });

  // Public: Issue single-use 4-digit human confirmation challenge for order submission
  app.get('/api/order-challenge', (_req, res) => {
    const challenge = createOrderChallenge(sessionSecret);
    res.json(challenge);
  });

  // Public: Fetch all menu items (from fast memory cache)
  app.get('/api/menu', (_req, res) => {
    res.json({ items: cachedMenu });
  });

  // Admin: Verify password and issue signed session token + HttpOnly SameSite cookie
  app.post('/api/admin/verify', async (req, res) => {
    try {
      if (!requireCsrf(req, res)) return;

      const ip = getClientIp(req);
      // Apply stricter admin login rate limiter
      const loginRate = adminLoginLimiter.record(ip);
      if (!loginRate.allowed) {
        res.setHeader('Retry-After', String(loginRate.retryAfterSeconds));
        res.status(429).json({
          ok: false,
          error: `Too many failed login attempts. Try again in ${Math.ceil(
            loginRate.retryAfterSeconds / 60
          )} minute(s).`,
        });
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!verifyPasswordConstantTime(password, adminPassword)) {
        const recorded = loginFailureLimiter.record(ip);
        if (loginDelayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, loginDelayMs));
        }
        const remainingMsg =
          recorded.remaining > 0
            ? ` (${recorded.remaining} attempt${recorded.remaining === 1 ? '' : 's'} remaining)`
            : '';
        res.status(401).json({
          ok: false,
          error: `Incorrect admin password.${remainingMsg}`,
        });
        return;
      }

      loginFailureLimiter.reset(ip);
      const token = createAdminToken(sessionSecret);
      const csrfToken = issueCsrfCookie(req, res);
      const httpsActive = isHttpsRequest(req);

      // SameSite=lax is correct since frontend and backend share the same domain on Railway.
      // Use secure: true in production (behind HTTPS proxy).
      const isProduction = process.env.NODE_ENV === 'production';
      res.append(
        'Set-Cookie',
        serializeCookie('coco_admin_session', token, {
          httpOnly: true,
          secure: httpsActive || isProduction,
          sameSite: 'lax',
          path: '/',
          maxAgeSeconds: 4 * 60 * 60,
        })
      );

      res.json({ ok: true, token, csrfToken });
    } catch (err) {
      console.error('[admin/verify] unexpected error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error' });
    }
  });

  // Admin: Revoke active session token & clear HttpOnly cookie
  app.post('/api/admin/logout', (req, res) => {
    if (!requireCsrf(req, res)) return;

    const token = extractAdminToken(req);
    const verified = verifyAdminToken(token, sessionSecret, revokedJtis);
    if (verified.valid && verified.jti) {
      revokedJtis.add(verified.jti);
      if (revokedJtis.size > 5000) {
        revokedJtis.clear();
      }
    }

    // SameSite=lax is correct since frontend and backend share the same domain on Railway.
    // Use secure: true in production (behind HTTPS proxy).
    const isProduction = process.env.NODE_ENV === 'production';
    res.append(
      'Set-Cookie',
      serializeCookie('coco_admin_session', '', {
        httpOnly: true,
        secure: isHttpsRequest(req) || isProduction,
        sameSite: 'lax',
        path: '/',
        maxAgeSeconds: 0,
      })
    );
    res.json({ ok: true });
  });

  // Admin: Add new menu item
  app.post('/api/menu', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const validation = validateMenuItemInput({
      name: String(req.body?.name ?? ''),
      description: String(req.body?.description ?? ''),
      price: req.body?.price,
      category: req.body?.category,
      imageUrl: String(req.body?.imageUrl ?? ''),
      isHighlight: Boolean(req.body?.isHighlight),
    });

    if (!validation.valid || !validation.sanitized) {
      res.status(400).json({ error: validation.error || 'Invalid menu item data.' });
      return;
    }

    const slugBase =
      validation.sanitized.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'dish';
    const id = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;

    const newItem: MenuItem = {
      id,
      ...validation.sanitized,
    };

    const updated = [newItem, ...cachedMenu];
    saveMenu(updated);
    res.status(201).json({ item: newItem, items: updated });
  });

  // Admin: Update menu item
  app.patch('/api/menu/:id', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const id = String(req.params.id ?? '').trim();
    if (!isSafeIdentifier(id)) {
      res.status(400).json({ error: 'Invalid menu item identifier.' });
      return;
    }

    const index = cachedMenu.findIndex((entry) => entry.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }

    const current = cachedMenu[index];
    const nextCandidate = {
      name: req.body?.name !== undefined ? String(req.body.name) : current.name,
      description:
        req.body?.description !== undefined
          ? String(req.body.description)
          : current.description,
      price: req.body?.price !== undefined ? req.body.price : current.price,
      category: req.body?.category ?? current.category,
      imageUrl:
        req.body?.imageUrl !== undefined ? String(req.body.imageUrl) : current.imageUrl,
      isHighlight:
        req.body?.isHighlight !== undefined
          ? Boolean(req.body.isHighlight)
          : current.isHighlight,
    };

    const validation = validateMenuItemInput(nextCandidate);
    if (!validation.valid || !validation.sanitized) {
      res.status(400).json({ error: validation.error || 'Invalid update fields.' });
      return;
    }

    const updatedItem: MenuItem = {
      id: current.id,
      ...validation.sanitized,
    };

    const updatedItems = [...cachedMenu];
    updatedItems[index] = updatedItem;
    saveMenu(updatedItems);

    res.json({ item: updatedItem, items: updatedItems });
  });

  // Admin: Delete menu item
  app.delete('/api/menu/:id', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const id = String(req.params.id ?? '').trim();
    if (!isSafeIdentifier(id)) {
      res.status(400).json({ error: 'Invalid menu item identifier.' });
      return;
    }

    const filtered = cachedMenu.filter((entry) => entry.id !== id);
    if (filtered.length === cachedMenu.length) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }

    saveMenu(filtered);
    res.json({ items: filtered });
  });

  // Admin: View all customer orders (protected & decrypted on demand) + trust metadata
  app.get('/api/orders', (req, res) => {
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const completedCounts = new Map<string, number>();
    for (const order of cachedOrders) {
      if (order.status === 'completed') {
        const phone = normalizePhoneNumber(order.customerPhone);
        if (phone) {
          completedCounts.set(phone, (completedCounts.get(phone) ?? 0) + 1);
        }
      }
    }

    const enrichedOrders = cachedOrders.map((order) => {
      const phone = normalizePhoneNumber(order.customerPhone);
      const totalCompleted = phone ? (completedCounts.get(phone) ?? 0) : 0;
      const priorCompletedCount =
        order.status === 'completed' ? Math.max(0, totalCompleted - 1) : totalCompleted;
      return {
        ...order,
        priorCompletedCount,
      };
    });

    res.json({
      orders: enrichedOrders,
      blockedPhones: cachedBlockedPhones,
      encryptedAtRest: true,
    });
  });

  // Admin: Block a fake/prank phone number (and optionally cancel its order)
  app.post('/api/admin/blocked-phones', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const normalizedPhone = normalizePhoneNumber(String(req.body?.phone ?? ''));
    if (normalizedPhone.length < 7 || normalizedPhone.length > 15) {
      res.status(400).json({ error: 'Invalid phone number to block.' });
      return;
    }

    if (!cachedBlockedPhones.includes(normalizedPhone)) {
      saveBlockedPhones([normalizedPhone, ...cachedBlockedPhones].slice(0, 500));
    }

    const orderNumber = String(req.body?.orderNumber ?? '').trim();
    if (orderNumber && ORDER_NUMBER_RE.test(orderNumber)) {
      const idx = cachedOrders.findIndex((o) => o.orderNumber === orderNumber);
      if (idx !== -1 && cachedOrders[idx].status !== 'completed') {
        const updated = [...cachedOrders];
        updated[idx] = {
          ...updated[idx],
          status: 'cancelled',
          cancelledBy: 'admin',
        };
        saveOrders(updated);
      }
    }

    res.json({
      blockedPhones: cachedBlockedPhones,
      orders: cachedOrders,
    });
  });

  // Admin: Unblock a phone number
  app.delete('/api/admin/blocked-phones/:phone', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const normalizedPhone = normalizePhoneNumber(String(req.params.phone ?? ''));
    if (!normalizedPhone) {
      res.status(400).json({ error: 'Invalid phone number.' });
      return;
    }

    const filtered = cachedBlockedPhones.filter((p) => p !== normalizedPhone);
    saveBlockedPhones(filtered);
    res.json({ blockedPhones: cachedBlockedPhones });
  });

  // Public: Get active offers
  app.get('/api/offers', (_req, res) => {
    const activeOffers = cachedOffers.filter((o) => o.isActive);
    res.json({ offers: activeOffers });
  });

  // Admin: Get all offers (including inactive)
  app.get('/api/admin/offers', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;
    res.json({ offers: cachedOffers });
  });

  // Admin: Create a new offer
  app.post('/api/admin/offers', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const { title, description, originalPrice, offerPrice, imageUrl, category, linkedMenuItemId, isActive } = req.body as Partial<NewOfferInput>;

    if (!title || !title.trim()) {
      res.status(400).json({ error: 'Title is required.' });
      return;
    }
    if (!description || !description.trim()) {
      res.status(400).json({ error: 'Description is required.' });
      return;
    }
    const origPrice = Number(originalPrice);
    const offPrice = Number(offerPrice);
    if (!Number.isFinite(origPrice) || origPrice <= 0) {
      res.status(400).json({ error: 'Original price must be a positive number.' });
      return;
    }
    if (!Number.isFinite(offPrice) || offPrice <= 0) {
      res.status(400).json({ error: 'Offer price must be a positive number.' });
      return;
    }
    if (offPrice >= origPrice) {
      res.status(400).json({ error: 'Offer price must be lower than original price.' });
      return;
    }
    if (!imageUrl || !imageUrl.trim()) {
      res.status(400).json({ error: 'Image URL is required.' });
      return;
    }
    if (!category || !category.trim()) {
      res.status(400).json({ error: 'Category is required.' });
      return;
    }

    const now = new Date().toISOString();
    const newOffer: Offer = {
      id: crypto.randomUUID(),
      title: title.trim(),
      description: description.trim(),
      originalPrice: origPrice,
      offerPrice: offPrice,
      imageUrl: imageUrl.trim(),
      category: category as Offer['category'],
      linkedMenuItemId: linkedMenuItemId?.trim() || undefined,
      isActive: isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };

    cachedOffers.unshift(newOffer);
    saveOffers(cachedOffers);

    res.status(201).json({ offer: newOffer, offers: cachedOffers });
  });

  // Admin: Update an offer
  app.patch('/api/admin/offers/:id', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const id = String(req.params.id ?? '').trim();
    const index = cachedOffers.findIndex((o) => o.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Offer not found.' });
      return;
    }

    const current = cachedOffers[index];
    const { title, description, originalPrice, offerPrice, imageUrl, category, linkedMenuItemId, isActive } = req.body as Partial<NewOfferInput>;

    const updates: Partial<Offer> = {};

    if (title !== undefined) {
      if (!title.trim()) {
        res.status(400).json({ error: 'Title cannot be empty.' });
        return;
      }
      updates.title = title.trim();
    }
    if (description !== undefined) {
      if (!description.trim()) {
        res.status(400).json({ error: 'Description cannot be empty.' });
        return;
      }
      updates.description = description.trim();
    }
    if (originalPrice !== undefined) {
      const origPrice = Number(originalPrice);
      if (!Number.isFinite(origPrice) || origPrice <= 0) {
        res.status(400).json({ error: 'Original price must be a positive number.' });
        return;
      }
      updates.originalPrice = origPrice;
    }
    if (offerPrice !== undefined) {
      const offPrice = Number(offerPrice);
      if (!Number.isFinite(offPrice) || offPrice <= 0) {
        res.status(400).json({ error: 'Offer price must be a positive number.' });
        return;
      }
      updates.offerPrice = offPrice;
    }
    if (imageUrl !== undefined) {
      if (!imageUrl.trim()) {
        res.status(400).json({ error: 'Image URL cannot be empty.' });
        return;
      }
      updates.imageUrl = imageUrl.trim();
    }
    if (category !== undefined) {
      if (!category.trim()) {
        res.status(400).json({ error: 'Category cannot be empty.' });
        return;
      }
      updates.category = category as Offer['category'];
    }
    if (linkedMenuItemId !== undefined) {
      updates.linkedMenuItemId = linkedMenuItemId.trim() || undefined;
    }
    if (isActive !== undefined) {
      updates.isActive = Boolean(isActive);
    }

    // Validate prices if both are being updated
    const newOrigPrice = updates.originalPrice ?? current.originalPrice;
    const newOffPrice = updates.offerPrice ?? current.offerPrice;
    if (newOffPrice >= newOrigPrice) {
      res.status(400).json({ error: 'Offer price must be lower than original price.' });
      return;
    }

    const updatedOffer: Offer = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    cachedOffers[index] = updatedOffer;
    saveOffers(cachedOffers);

    res.json({ offer: updatedOffer, offers: cachedOffers });
  });

  // Admin: Delete an offer
  app.delete('/api/admin/offers/:id', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const id = String(req.params.id ?? '').trim();
    const filtered = cachedOffers.filter((o) => o.id !== id);
    if (filtered.length === cachedOffers.length) {
      res.status(404).json({ error: 'Offer not found.' });
      return;
    }

    cachedOffers = filtered;
    saveOffers(cachedOffers);

    res.json({ offers: cachedOffers });
  });

  // Admin: Update order status or direct payment status
  app.patch('/api/orders/:orderNumber', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const orderNumber = String(req.params.orderNumber ?? '').trim();
    if (!ORDER_NUMBER_RE.test(orderNumber)) {
      res.status(400).json({ error: 'Invalid order number format.' });
      return;
    }

    const nextStatus = req.body?.status as OrderStatus | undefined;
    const nextPaymentStatus = req.body?.paymentStatus as PaymentStatus | undefined;

    if (nextStatus === undefined && nextPaymentStatus === undefined) {
      res.status(400).json({ error: 'No valid update fields provided.' });
      return;
    }
    if (nextStatus !== undefined && !VALID_ORDER_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    if (
      nextPaymentStatus !== undefined &&
      !VALID_PAYMENT_STATUSES.has(nextPaymentStatus)
    ) {
      res.status(400).json({ error: 'Invalid payment status.' });
      return;
    }

    const index = cachedOrders.findIndex((o) => o.orderNumber === orderNumber);
    if (index === -1) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const current = cachedOrders[index];
    const updatedOrder: OrderReceipt = {
      ...current,
      status: nextStatus ?? current.status ?? 'new',
      paymentStatus:
        nextPaymentStatus ?? current.paymentStatus ?? 'collect_on_arrival',
    };
    const updatedOrders = [...cachedOrders];
    updatedOrders[index] = updatedOrder;
    saveOrders(updatedOrders);

    res.json({ order: updatedOrder, orders: updatedOrders });
  });

  // Admin: Delete an order
  app.delete('/api/orders/:orderNumber', (req, res) => {
    if (!requireCsrf(req, res)) return;
    const auth = requireAdmin(req, res);
    if (!auth.ok) return;

    const orderNumber = String(req.params.orderNumber ?? '').trim();
    if (!ORDER_NUMBER_RE.test(orderNumber)) {
      res.status(400).json({ error: 'Invalid order number format.' });
      return;
    }

    const filtered = cachedOrders.filter((o) => o.orderNumber !== orderNumber);
    if (filtered.length === cachedOrders.length) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    saveOrders(filtered);
    res.json({ orders: filtered });
  });

  // Public: Customer self-cancel within 15 minutes while order is still 'new'
  app.post('/api/orders/:orderNumber/cancel', (req, res) => {
    if (!requireCsrf(req, res)) return;

    const orderNumber = String(req.params.orderNumber ?? '').trim();
    if (!ORDER_NUMBER_RE.test(orderNumber)) {
      res.status(400).json({ error: 'Invalid order number format.' });
      return;
    }

    const cancelToken = typeof req.body?.cancelToken === 'string' ? req.body.cancelToken : '';
    if (!verifyOrderCancelToken(cancelToken, orderNumber, sessionSecret)) {
      res.status(403).json({
        error: 'Self-cancellation window expired or token invalid. Please call 012 22204651.',
      });
      return;
    }

    const index = cachedOrders.findIndex((o) => o.orderNumber === orderNumber);
    if (index === -1) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const current = cachedOrders[index];
    if (current.status === 'cancelled') {
      res.json({ order: current });
      return;
    }
    if ((current.status ?? 'new') !== 'new') {
      res.status(409).json({
        error: 'Your order is already being prepared. Please call 012 22204651 to modify.',
      });
      return;
    }

    const updatedOrder: OrderReceipt = {
      ...current,
      status: 'cancelled',
      cancelledBy: 'customer',
    };
    const updatedOrders = [...cachedOrders];
    updatedOrders[index] = updatedOrder;
    saveOrders(updatedOrders);

    res.json({ order: updatedOrder });
  });

  // Public: Submit delivery, takeaway, or dine-in order (Anti-fake verified + CSRF protected + encrypted at rest)
  app.post('/api/orders', (req, res) => {
    if (!requireCsrf(req, res)) return;

    if (!config.disableRateLimit) {
      const ip = getClientIp(req);
      const rate = orderLimiter.record(ip);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        res.status(429).json({
          error: `Too many orders submitted. Please wait ${rate.retryAfterSeconds} seconds.`,
        });
        return;
      }
    }

    // Silent automated-bot honeypot rejection
    if (typeof req.body?.website === 'string' && req.body.website.trim().length > 0) {
      res.status(400).json({ error: 'Unable to submit order. Please try again.' });
      return;
    }

    const rawType = req.body?.orderType;
    const orderType: OrderType = VALID_ORDER_TYPES.has(rawType) ? rawType : 'takeaway';

    const rawPaymentMethod = req.body?.paymentMethod;
    if (
      rawPaymentMethod !== undefined &&
      !VALID_PAYMENT_METHODS.has(rawPaymentMethod)
    ) {
      res.status(400).json({ error: 'Please choose a valid direct payment method.' });
      return;
    }
    const paymentMethod: PaymentMethod = VALID_PAYMENT_METHODS.has(rawPaymentMethod)
      ? rawPaymentMethod
      : 'cash';

    const customerName = sanitizePlainText(String(req.body?.customerName ?? ''), 80);
    const customerPhone = sanitizePlainText(String(req.body?.customerPhone ?? ''), 25);
    const customerAddress = sanitizePlainText(String(req.body?.customerAddress ?? ''), 240);
    const paymentNote = sanitizePlainText(String(req.body?.paymentNote ?? ''), 120);
    const notes = sanitizePlainText(String(req.body?.notes ?? ''), 300);

    // Optional location from map picker
    const locationLat = typeof req.body?.locationLat === 'number' && Number.isFinite(req.body.locationLat)
      ? req.body.locationLat
      : undefined;
    const locationLng = typeof req.body?.locationLng === 'number' && Number.isFinite(req.body.locationLng)
      ? req.body.locationLng
      : undefined;
    const mapsUrl = typeof req.body?.mapsUrl === 'string' && req.body.mapsUrl.startsWith('https://www.google.com/maps')
      ? req.body.mapsUrl
      : (locationLat !== undefined && locationLng !== undefined
          ? `https://www.google.com/maps?q=${locationLat},${locationLng}`
          : undefined);

    const safeItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : [];

    // Build combined catalog: menu items + active offers
    const catalogMap = new Map<string, { id: string; name: string; price: number; isOffer: boolean }>();
    for (const item of cachedMenu) {
      catalogMap.set(item.id, { id: item.id, name: item.name, price: item.price, isOffer: false });
    }
    for (const offer of cachedOffers) {
      if (offer.isActive) {
        catalogMap.set(offer.id, { id: offer.id, name: offer.title, price: offer.offerPrice, isOffer: true });
      }
    }

    const mergedQuantities = new Map<string, number>();
    for (const entry of safeItems) {
      const id = typeof entry?.id === 'string' ? entry.id : '';
      if (!isSafeIdentifier(id)) continue;
      const match = catalogMap.get(id);
      if (!match) continue;
      const rawQty = Number(entry?.quantity);
      if (!Number.isFinite(rawQty) || rawQty < 1) continue;
      const clampedQty = Math.min(99, Math.floor(rawQty));
      const existing = mergedQuantities.get(id) ?? 0;
      mergedQuantities.set(id, Math.min(99, existing + clampedQty));
    }

    const normalizedItems: OrderReceipt['items'] = [];
    let subtotal = 0;
    let totalCount = 0;

    for (const [id, qty] of mergedQuantities.entries()) {
      const match = catalogMap.get(id);
      if (!match) continue;
      normalizedItems.push({
        id: match.id,
        name: match.name,
        price: match.price,
        quantity: qty,
      });
      subtotal += match.price * qty;
      totalCount += qty;
    }

    const validation = validateOrderInput({
      orderType,
      paymentMethod,
      customerName,
      customerPhone,
      customerAddress,
      itemCount: totalCount,
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    if (normalizedItems.length === 0) {
      res.status(400).json({ error: 'No valid menu items in order.' });
      return;
    }

    // Single-use 4-digit human confirmation challenge
    const challengeCheck = verifyOrderChallenge({
      challengeToken: String(req.body?.orderChallengeToken ?? ''),
      verificationCode: String(req.body?.orderChallengeCode ?? ''),
      secret: sessionSecret,
      usedNonces: usedChallengeNonces,
    });
    if (!challengeCheck.valid) {
      res.status(400).json({
        error:
          challengeCheck.reason ||
          'Please enter the 4-digit confirmation code shown on screen.',
        challengeInvalid: true,
      });
      return;
    }

    const normalizedPhone = normalizePhoneNumber(customerPhone);
    if (cachedBlockedPhones.includes(normalizedPhone)) {
      res.status(403).json({
        error:
          'Online ordering is restricted for this phone number. Please call 012 22204651.',
      });
      return;
    }

    const roundedSubtotal = Math.round(subtotal * 100) / 100;
    const nowMs = Date.now();
    const activeOrdersForPhone = cachedOrders.filter(
      (o) =>
        normalizePhoneNumber(o.customerPhone) === normalizedPhone &&
        (o.status === 'new' || o.status === 'preparing')
    );

    const recentDuplicate = activeOrdersForPhone.find((o) => {
      const createdMs = Date.parse(o.createdAt);
      if (!Number.isFinite(createdMs) || nowMs - createdMs > 5 * 60 * 1000) {
        return false;
      }
      if (o.subtotal !== roundedSubtotal || o.items.length !== normalizedItems.length) {
        return false;
      }
      return o.items.every(
        (item, idx) =>
          item.id === normalizedItems[idx].id && item.quantity === normalizedItems[idx].quantity
      );
    });

    if (recentDuplicate) {
      res.status(409).json({
        error: `Order #${recentDuplicate.orderNumber} with these exact dishes was already sent just now. Call 012 22204651 if you want to add another.`,
      });
      return;
    }

    if (activeOrdersForPhone.length >= 2) {
      res.status(429).json({
        error:
          'You already have 2 active orders in progress. Please wait until they finish or call 012 22204651.',
      });
      return;
    }

    const priorCompletedCount = cachedOrders.filter(
      (o) =>
        normalizePhoneNumber(o.customerPhone) === normalizedPhone &&
        o.status === 'completed'
    ).length;

    const orderNumber = generateUniqueOrderNumber(cachedOrders);
    const cancelToken = createOrderCancelToken(orderNumber, sessionSecret);

    const receipt: OrderReceipt = {
      orderNumber,
      orderType,
      status: 'new',
      paymentMethod,
      paymentStatus: 'collect_on_arrival',
      paymentNote: paymentNote || undefined,
      handoverPin: crypto.randomInt(1000, 10000).toString(),
      humanVerified: true,
      priorCompletedCount,
      customerName,
      customerPhone,
      customerAddress: customerAddress || undefined,
      notes: notes || undefined,
      locationLat,
      locationLng,
      mapsUrl,
      items: normalizedItems,
      subtotal: roundedSubtotal,
      createdAt: new Date().toISOString(),
    };

    saveOrders([receipt, ...cachedOrders].slice(0, 500));

    // Send background notifications (non-blocking, fire-and-forget)
    const notificationMessage = formatOrderNotification(receipt);
    void sendCallMeBotNotification(notificationMessage);
    void sendTelegramNotification(notificationMessage);

    res.status(201).json({ receipt: { ...receipt, cancelToken } });
  });

  // Safe error handler
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ error: 'Invalid JSON request payload.' });
        return;
      }
      res.status(500).json({ error: 'An unexpected server error occurred.' });
    }
  );

  return app;
}

async function startServer(): Promise<void> {
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const keyPath = process.env.HTTPS_KEY_PATH;
  const certPath = process.env.HTTPS_CERT_PATH;

  if (keyPath && certPath && fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    const tlsOptions = {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    };
    https.createServer(tlsOptions, app).listen(PORT, '0.0.0.0', () => {
      console.log(`Coco Restaurants Madinaty HTTPS server listening on https://localhost:${PORT}`);
    });
    return;
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Coco Restaurants Madinaty server listening on http://localhost:${PORT}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer();
}
