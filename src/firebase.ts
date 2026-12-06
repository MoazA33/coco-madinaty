import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
  logEvent,
  type Analytics,
} from 'firebase/analytics';
import { GoogleAuthProvider, getAuth, type Auth } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { MenuItem, OrderReceipt } from './types/menu';
import { normalizePhoneNumber, sanitizePlainText } from './utils/menuLogic';

// Check if Firebase config is valid (has required fields)
const isFirebaseConfigured = () => {
  if (typeof window === 'undefined') return false;
  return !!(
    firebaseConfig?.projectId &&
    firebaseConfig?.apiKey &&
    firebaseConfig?.authDomain &&
    firebaseConfig?.firestoreDatabaseId &&
    firebaseConfig.apiKey !== 'YOUR_API_KEY' &&
    firebaseConfig.projectId !== 'YOUR_PROJECT_ID'
  );
};

export const firebaseProjectId = isFirebaseConfigured() ? firebaseConfig.projectId : '';
export const firebaseMeasurementId = isFirebaseConfigured() ? (firebaseConfig.measurementId || '') : '';

// Initialize Firebase app only if configured
let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;
let googleProvider: GoogleAuthProvider | null = null;

if (isFirebaseConfigured()) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
}

let analyticsInstance: Analytics | null = null;
let analyticsInitPromise: Promise<Analytics | null> | null = null;

export function initFirebaseAnalytics(): Promise<Analytics | null> {
  if (!isFirebaseConfigured()) return Promise.resolve(null);
  if (analyticsInitPromise) return analyticsInitPromise;
  if (typeof window === 'undefined' || !firebaseConfig.measurementId) {
    analyticsInitPromise = Promise.resolve(null);
    return analyticsInitPromise;
  }
  analyticsInitPromise = isAnalyticsSupported()
    .then((supported) => {
      if (!supported || !app) return null;
      analyticsInstance = getAnalytics(app);
      return analyticsInstance;
    })
    .catch(() => null);
  return analyticsInitPromise;
}

export function trackFirebaseEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (!isFirebaseConfigured()) return;
  if (analyticsInstance) {
    try {
      logEvent(analyticsInstance, eventName, params);
    } catch {
      // Ignore analytics failures in restricted browsers
    }
    return;
  }
  void initFirebaseAnalytics().then((instance) => {
    if (instance) {
      try {
        logEvent(instance, eventName, params);
      } catch {
        // Ignore analytics failures in restricted browsers
      }
    }
  });
}

// Export getters that handle uninitialized state gracefully
export function getFirebaseApp(): FirebaseApp | null {
  return app;
}

export function getFirebaseDb(): Firestore | null {
  return db;
}

export function getFirebaseAuth(): Auth | null {
  return auth;
}

export function getGoogleProvider(): GoogleAuthProvider | null {
  return googleProvider;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (!isFirebaseConfigured() || !db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

if (typeof window !== 'undefined') {
  void initFirebaseAnalytics();
  void testConnection();
}

// Helper to check if Firestore operations can proceed
export function isFirestoreReady(): boolean {
  return isFirebaseConfigured() && !!db;
}

// Helper to check if Auth operations can proceed
export function isAuthReady(): boolean {
  return isFirebaseConfigured() && !!auth;
}

const SAFE_DOC_ID_RE = /^[a-zA-Z0-9_\-]+$/;

function toSafeDocId(raw: string): string | null {
  const cleaned = raw.trim().slice(0, 128);
  return SAFE_DOC_ID_RE.test(cleaned) ? cleaned : null;
}

function buildMenuPayload(item: MenuItem): Record<string, unknown> | null {
  const id = toSafeDocId(item.id);
  if (!id) return null;
  const payload: Record<string, unknown> = {
    id,
    name: sanitizePlainText(item.name, 90),
    description: sanitizePlainText(item.description, 400),
    price: Math.min(100000, Math.max(0.01, Number(item.price) || 1)),
    category: item.category,
    imageUrl: String(item.imageUrl || '').slice(0, 350000),
    updatedAt: serverTimestamp(),
  };
  if (item.isHighlight !== undefined) {
    payload.isHighlight = Boolean(item.isHighlight);
  }
  return payload;
}

function buildOrderPayload(order: OrderReceipt): Record<string, unknown> | null {
  const orderNumber = toSafeDocId(order.orderNumber);
  if (!orderNumber || order.items.length === 0) return null;

  const payload: Record<string, unknown> = {
    orderNumber,
    orderType: order.orderType,
    status: order.status ?? 'new',
    paymentMethod: order.paymentMethod ?? 'cash',
    paymentStatus: order.paymentStatus ?? 'collect_on_arrival',
    humanVerified: Boolean(order.humanVerified ?? true),
    priorCompletedCount: Math.min(
      10000,
      Math.max(0, Math.floor(Number(order.priorCompletedCount ?? 0)))
    ),
    customerName: sanitizePlainText(order.customerName, 80),
    customerPhone: sanitizePlainText(order.customerPhone, 25),
    items: order.items.slice(0, 50).map((entry) => ({
      id: sanitizePlainText(entry.id, 128),
      name: sanitizePlainText(entry.name, 90),
      price: Number(entry.price) || 0,
      quantity: Math.max(1, Math.min(99, Math.floor(Number(entry.quantity) || 1))),
    })),
    subtotal: Math.min(500000, Math.max(0.01, Number(order.subtotal) || 1)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const paymentNote = sanitizePlainText(order.paymentNote ?? '', 120);
  if (paymentNote) payload.paymentNote = paymentNote;
  const handoverPin = sanitizePlainText(order.handoverPin ?? '', 8);
  if (handoverPin) payload.handoverPin = handoverPin;
  if (order.cancelledBy === 'customer' || order.cancelledBy === 'admin') {
    payload.cancelledBy = order.cancelledBy;
  }
  const address = sanitizePlainText(order.customerAddress ?? '', 240);
  if (address) payload.customerAddress = address;
  const notes = sanitizePlainText(order.notes ?? '', 300);
  if (notes) payload.notes = notes;

  return payload;
}

export async function upsertMenuItemToFirestore(item: MenuItem): Promise<void> {
  if (!isFirestoreReady() || !db) return;
  const id = toSafeDocId(item.id);
  const payload = buildMenuPayload(item);
  if (!id || !payload) return;
  const docPath = `menuItems/${id}`;
  try {
    await setDoc(doc(db, 'menuItems', id), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteMenuItemFromFirestore(itemId: string): Promise<void> {
  if (!isFirestoreReady() || !db) return;
  const id = toSafeDocId(itemId);
  if (!id) return;
  const docPath = `menuItems/${id}`;
  try {
    await deleteDoc(doc(db, 'menuItems', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function syncMenuItemsToFirestore(items: MenuItem[]): Promise<number> {
  if (!isFirestoreReady() || !db) return 0;
  let synced = 0;
  try {
    const chunks: MenuItem[][] = [];
    for (let i = 0; i < items.length; i += 250) {
      chunks.push(items.slice(i, i + 250));
    }
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        const id = toSafeDocId(item.id);
        const payload = buildMenuPayload(item);
        if (!id || !payload) continue;
        batch.set(doc(db, 'menuItems', id), payload, { merge: false });
        synced++;
      }
      await batch.commit();
    }
    return synced;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'menuItems');
  }
}

export async function upsertOrderToFirestore(order: OrderReceipt): Promise<void> {
  if (!isFirestoreReady() || !db) return;
  const orderNumber = toSafeDocId(order.orderNumber);
  const payload = buildOrderPayload(order);
  if (!orderNumber || !payload) return;
  const docPath = `orders/${orderNumber}`;
  try {
    await setDoc(doc(db, 'orders', orderNumber), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteOrderFromFirestore(orderNumber: string): Promise<void> {
  if (!isFirestoreReady() || !db) return;
  const id = toSafeDocId(orderNumber);
  if (!id) return;
  const docPath = `orders/${id}`;
  try {
    await deleteDoc(doc(db, 'orders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function syncOrdersToFirestore(orders: OrderReceipt[]): Promise<number> {
  if (!isFirestoreReady() || !db) return 0;
  let synced = 0;
  try {
    const chunks: OrderReceipt[][] = [];
    for (let i = 0; i < orders.length; i += 250) {
      chunks.push(orders.slice(i, i + 250));
    }
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const order of chunk) {
        const id = toSafeDocId(order.orderNumber);
        const payload = buildOrderPayload(order);
        if (!id || !payload) continue;
        batch.set(doc(db, 'orders', id), payload, { merge: false });
        synced++;
      }
      await batch.commit();
    }
    return synced;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}

export async function upsertBlockedPhoneToFirestore(
  phone: string,
  reason = 'Fake or prank order'
): Promise<void> {
  if (!isFirestoreReady() || !db || !auth) return;
  const normalized = normalizePhoneNumber(phone);
  const uid = auth.currentUser?.uid;
  if (!normalized || normalized.length < 7 || normalized.length > 20 || !uid) return;
  const docPath = `blockedPhones/${normalized}`;
  try {
    await setDoc(
      doc(db, 'blockedPhones', normalized),
      {
        phone: normalized,
        reason: sanitizePlainText(reason, 200),
        blockedByUid: uid,
        blockedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteBlockedPhoneFromFirestore(phone: string): Promise<void> {
  if (!isFirestoreReady() || !db) return;
  const normalized = normalizePhoneNumber(phone);
  if (!normalized) return;
  const docPath = `blockedPhones/${normalized}`;
  try {
    await deleteDoc(doc(db, 'blockedPhones', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function syncBlockedPhonesToFirestore(phones: string[]): Promise<number> {
  if (!isFirestoreReady() || !db || !auth) return 0;
  const uid = auth.currentUser?.uid;
  if (!uid) return 0;
  let synced = 0;
  try {
    const batch = writeBatch(db);
    for (const rawPhone of phones.slice(0, 250)) {
      const normalized = normalizePhoneNumber(rawPhone);
      if (!normalized || normalized.length < 7 || normalized.length > 20) continue;
      batch.set(
        doc(db, 'blockedPhones', normalized),
        {
          phone: normalized,
          reason: 'Blocked via Admin Panel',
          blockedByUid: uid,
          blockedAt: serverTimestamp(),
        },
        { merge: false }
      );
      synced++;
    }
    await batch.commit();
    return synced;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'blockedPhones');
  }
}

export function ensureBootstrappedAdminProfile(): Promise<void> {
  if (!isAuthReady() || !auth || !db) return Promise.resolve();
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) {
    return Promise.resolve();
  }
  const email = user.email.toLowerCase();
  if (email !== 'drmona1877@gmail.com') {
    return Promise.resolve();
  }
  const docPath = `admins/${user.uid}`;
  return setDoc(
    doc(db, 'admins', user.uid),
    {
      uid: user.uid,
      email: user.email,
      role: 'owner',
      createdAt: serverTimestamp(),
    },
    { merge: false }
  ).catch((error) => {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  });
}

// Keep unused collection import out if unneeded
void collection;
