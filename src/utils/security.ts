import crypto from 'crypto';

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function verifyPasswordConstantTime(candidate: string, expected: string): boolean {
  if (typeof candidate !== 'string' || typeof expected !== 'string' || !expected) {
    return false;
  }
  const candidateHash = sha256Buffer(candidate);
  const expectedHash = sha256Buffer(expected);
  return crypto.timingSafeEqual(candidateHash, expectedHash);
}

interface TokenPayload {
  jti: string;
  iat: number;
  exp: number;
}

export function createAdminToken(
  secret: string,
  ttlMs = 4 * 60 * 60 * 1000
): string {
  const now = Date.now();
  const payload: TokenPayload = {
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: now + ttlMs,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyAdminToken(
  token: string,
  secret: string,
  revokedJtis?: Set<string>
): { valid: boolean; jti?: string } {
  if (typeof token !== 'string' || !token) {
    return { valid: false };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false };
  }
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) {
    return { valid: false };
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return { valid: false };
  }

  try {
    const raw = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as Partial<TokenPayload>;
    if (
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp)
    ) {
      return { valid: false };
    }
    if (parsed.exp <= Date.now()) {
      return { valid: false };
    }
    if (revokedJtis && revokedJtis.has(parsed.jti)) {
      return { valid: false };
    }
    return { valid: true, jti: parsed.jti };
  } catch {
    return { valid: false };
  }
}

// --- CSRF Token Utilities (HMAC-signed + SameSite Cookie Double-Submit) ---

export function createCsrfToken(secret: string, ttlMs = 12 * 60 * 60 * 1000): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + ttlMs;
  const body = `${nonce}.${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyCsrfToken(token: string, secret: string): boolean {
  if (typeof token !== 'string' || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [nonce, expStr, providedSig] = parts;
  if (!nonce || !expStr || !providedSig) return false;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now()) {
    return false;
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${nonce}.${expStr}`)
    .digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// --- Human Order Confirmation Challenge & Self-Cancel Tokens ---

export function createOrderChallenge(
  secret: string,
  ttlMs = 15 * 60 * 1000
): {
  challengeToken: string;
  verificationCode: string;
  expiresInSeconds: number;
} {
  const nonce = crypto.randomBytes(12).toString('hex');
  const exp = Date.now() + ttlMs;
  const verificationCode = crypto.randomInt(1000, 10000).toString();
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`order-challenge:${nonce}.${exp}.${verificationCode}`)
    .digest('base64url');

  return {
    challengeToken: `${nonce}.${exp}.${sig}`,
    verificationCode,
    expiresInSeconds: Math.max(1, Math.floor(ttlMs / 1000)),
  };
}

export function verifyOrderChallenge(params: {
  challengeToken: string;
  verificationCode: string;
  secret: string;
  usedNonces?: Set<string>;
}): { valid: boolean; reason?: string } {
  const token = String(params.challengeToken ?? '').trim();
  const code = String(params.verificationCode ?? '').trim();
  if (!token || !/^\d{4}$/.test(code)) {
    return { valid: false, reason: 'Please enter the 4-digit confirmation code shown on screen.' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'Invalid verification challenge. Please refresh the code.' };
  }
  const [nonce, expStr, providedSig] = parts;
  if (!nonce || !expStr || !providedSig) {
    return { valid: false, reason: 'Invalid verification challenge. Please refresh the code.' };
  }

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now()) {
    return { valid: false, reason: 'Confirmation code expired. Please use the fresh code shown.' };
  }

  if (params.usedNonces && params.usedNonces.has(nonce)) {
    return { valid: false, reason: 'Confirmation code already used. Please request a fresh code.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', params.secret)
    .update(`order-challenge:${nonce}.${expStr}.${code}`)
    .digest('base64url');

  if (!constantTimeStringEqual(providedSig, expectedSig)) {
    return { valid: false, reason: 'The 4-digit confirmation code does not match.' };
  }

  if (params.usedNonces) {
    params.usedNonces.add(nonce);
    if (params.usedNonces.size > 10_000) {
      params.usedNonces.clear();
    }
  }

  return { valid: true };
}

export function createOrderCancelToken(
  orderNumber: string,
  secret: string,
  ttlMs = 15 * 60 * 1000
): string {
  const exp = Date.now() + ttlMs;
  const body = `${orderNumber}.${exp}`;
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`order-cancel:${body}`)
    .digest('base64url');
  return `${exp}.${sig}`;
}

export function verifyOrderCancelToken(
  token: string,
  orderNumber: string,
  secret: string
): boolean {
  if (typeof token !== 'string' || !token || !orderNumber) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expStr, providedSig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now()) {
    return false;
  }
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`order-cancel:${orderNumber}.${expStr}`)
    .digest('base64url');
  return constantTimeStringEqual(providedSig, expectedSig);
}

// --- Cookie Parsing & SameSite Serialization ---

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function serializeCookie(
  name: string,
  value: string,
  options: {
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: 'Strict' | 'Lax' | 'None';
    path?: string;
    maxAgeSeconds?: number;
  } = {}
): string {
  const segments = [`${name}=${encodeURIComponent(value)}`];
  segments.push(`Path=${options.path ?? '/'}`);
  if (options.maxAgeSeconds !== undefined) {
    segments.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`);
  }
  if (options.httpOnly) {
    segments.push('HttpOnly');
  }
  if (options.sameSite) {
    segments.push(`SameSite=${options.sameSite}`);
  }
  if (options.secure) {
    segments.push('Secure');
  }
  return segments.join('; ');
}

export function isSameOriginRequest(params: {
  origin?: string;
  referer?: string;
  host?: string;
  secFetchSite?: string;
}): boolean {
  if (params.secFetchSite === 'cross-site') {
    return false;
  }
  const host = (params.host ?? '').toLowerCase();

  // Allow Railway production domains (they share the same origin even if host header differs due to proxy)
  const isRailwayOrigin = (url: string) => {
    try {
      const parsed = new URL(url);
      return parsed.hostname.endsWith('.up.railway.app') || parsed.hostname === 'localhost';
    } catch {
      return false;
    }
  };

  if (params.origin) {
    try {
      const parsed = new URL(params.origin);
      const originHost = parsed.host.toLowerCase();
      // Allow if same host OR if Railway production origin (same deployment)
      if (host && originHost !== host && !isRailwayOrigin(params.origin)) {
        return false;
      }
    } catch {
      return false;
    }
  }
  if (params.referer && !params.origin) {
    try {
      const parsed = new URL(params.referer);
      const refererHost = parsed.host.toLowerCase();
      if (host && refererHost !== host && !isRailwayOrigin(params.referer)) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

// --- AES-256-GCM Authenticated Encryption for Stored Data ---

export interface EncryptedEnvelope {
  encrypted: true;
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  data: string;
}

export function deriveEncryptionKey(secretSeed: string): Buffer {
  return crypto.scryptSync(secretSeed, 'coco-madinaty-orders-salt-v1', 32);
}

export function encryptJsonPayload(payload: unknown, key: Buffer): EncryptedEnvelope {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encryptedBuf = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encrypted: true,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encryptedBuf.toString('base64'),
  };
}

export function decryptJsonPayload<T>(envelope: unknown, key: Buffer): T | null {
  if (!envelope || typeof envelope !== 'object') return null;
  const env = envelope as Partial<EncryptedEnvelope>;
  if (
    env.encrypted !== true ||
    env.alg !== 'aes-256-gcm' ||
    typeof env.iv !== 'string' ||
    typeof env.tag !== 'string' ||
    typeof env.data !== 'string'
  ) {
    return null;
  }
  try {
    const iv = Buffer.from(env.iv, 'base64');
    const tag = Buffer.from(env.tag, 'base64');
    const ciphertext = Buffer.from(env.data, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  } catch {
    return null;
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly windowMs: number;
  private readonly maxAttempts: number;
  private readonly hits = new Map<string, number[]>();

  constructor(options: { windowMs: number; maxAttempts: number }) {
    this.windowMs = options.windowMs;
    this.maxAttempts = options.maxAttempts;
  }

  private prune(key: string, now: number): number[] {
    const timestamps = this.hits.get(key) ?? [];
    const cutoff = now - this.windowMs;
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      this.hits.delete(key);
    } else {
      this.hits.set(key, active);
    }
    return active;
  }

  check(key: string, now = Date.now()): RateLimitResult {
    const active = this.prune(key, now);
    if (active.length >= this.maxAttempts) {
      const oldest = active[0];
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - now);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }
    return {
      allowed: true,
      remaining: Math.max(0, this.maxAttempts - active.length),
      retryAfterSeconds: 0,
    };
  }

  record(key: string, now = Date.now()): RateLimitResult {
    const status = this.check(key, now);
    if (!status.allowed) {
      return status;
    }
    const active = this.prune(key, now);
    active.push(now);
    this.hits.set(key, active);

    if (this.hits.size > 5000) {
      const firstKey = this.hits.keys().next().value;
      if (firstKey !== undefined) {
        this.hits.delete(firstKey);
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxAttempts - active.length),
      retryAfterSeconds: 0,
    };
  }

  reset(key: string): void {
    this.hits.delete(key);
  }
}
