import test from 'node:test';
import assert from 'node:assert/strict';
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
} from './security';

test('verifyPasswordConstantTime matches exact password and rejects mismatches', () => {
  assert.equal(verifyPasswordConstantTime('Coco@2026', 'Coco@2026'), true);
  assert.equal(verifyPasswordConstantTime('coco@2026', 'Coco@2026'), false);
  assert.equal(verifyPasswordConstantTime('Coco@2026 ', 'Coco@2026'), false);
  assert.equal(verifyPasswordConstantTime('', 'Coco@2026'), false);
  assert.equal(verifyPasswordConstantTime('anything', ''), false);
});

test('createAdminToken and verifyAdminToken enforce signature, expiry, and revocation', () => {
  const secret = 'test-secret-key-32-bytes-minimum';
  const token = createAdminToken(secret, 60_000);

  const ok = verifyAdminToken(token, secret);
  assert.equal(ok.valid, true);
  assert.ok(ok.jti);

  const [payload, sig] = token.split('.');
  const tamperedToken = `${payload}x.${sig}`;
  assert.equal(verifyAdminToken(tamperedToken, secret).valid, false);
  assert.equal(verifyAdminToken(token, 'wrong-secret').valid, false);

  const revoked = new Set<string>([ok.jti!]);
  assert.equal(verifyAdminToken(token, secret, revoked).valid, false);

  const expiredToken = createAdminToken(secret, -1000);
  assert.equal(verifyAdminToken(expiredToken, secret).valid, false);
});

test('CSRF token generation/verification and Origin checks reject cross-site forged requests', () => {
  const secret = 'csrf-secret-key-32-bytes-minimum';
  const csrf = createCsrfToken(secret, 60_000);
  assert.equal(verifyCsrfToken(csrf, secret), true);
  assert.equal(verifyCsrfToken(`${csrf}x`, secret), false);
  assert.equal(verifyCsrfToken(csrf, 'wrong-secret'), false);
  assert.equal(verifyCsrfToken(createCsrfToken(secret, -1000), secret), false);

  assert.equal(constantTimeStringEqual('abc', 'abc'), true);
  assert.equal(constantTimeStringEqual('abc', 'abd'), false);

  assert.equal(
    isSameOriginRequest({
      origin: 'https://evil-attacker.example',
      host: 'coco-madinaty.run.app',
    }),
    false
  );
  assert.equal(
    isSameOriginRequest({
      secFetchSite: 'cross-site',
      host: 'coco-madinaty.run.app',
    }),
    false
  );
  assert.equal(
    isSameOriginRequest({
      origin: 'https://coco-madinaty.run.app',
      host: 'coco-madinaty.run.app',
      secFetchSite: 'same-origin',
    }),
    true
  );
});

test('SameSite cookie serialization and parsing guard against prototype pollution', () => {
  const header = serializeCookie('coco_admin_session', 'tok.123', {
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
    maxAgeSeconds: 3600,
  });
  assert.ok(header.includes('HttpOnly'));
  assert.ok(header.includes('SameSite=Lax'));
  assert.ok(header.includes('Secure'));
  assert.ok(header.includes('Path=/'));

  const parsed = parseCookies('coco_csrf=abc%2E123; __proto__=evil; coco_admin_session=tok.123');
  assert.equal(parsed.coco_csrf, 'abc.123');
  assert.equal(parsed.coco_admin_session, 'tok.123');
  assert.equal(Object.getPrototypeOf(parsed), null);
});

test('AES-256-GCM encryption protects stored orders and detects tampering', () => {
  const key = deriveEncryptionKey('strong-test-secret');
  const sensitiveOrders = [
    { orderNumber: 'CM-1234', customerName: 'Mona', customerPhone: '01012345678' },
  ];

  const envelope = encryptJsonPayload(sensitiveOrders, key);
  assert.equal(envelope.encrypted, true);
  assert.equal(envelope.alg, 'aes-256-gcm');
  assert.equal(JSON.stringify(envelope).includes('01012345678'), false);
  assert.equal(JSON.stringify(envelope).includes('Mona'), false);

  const decrypted = decryptJsonPayload<typeof sensitiveOrders>(envelope, key);
  assert.deepEqual(decrypted, sensitiveOrders);

  // Tampered ciphertext must fail authentication tag check
  const tampered = { ...envelope, data: `${envelope.data.slice(0, -4)}AAAA` };
  assert.equal(decryptJsonPayload(tampered, key), null);

  // Wrong key must fail
  const wrongKey = deriveEncryptionKey('wrong-secret');
  assert.equal(decryptJsonPayload(envelope, wrongKey), null);
});

test('SlidingWindowRateLimiter blocks after maxAttempts and recovers after window/reset', () => {
  const limiter = new SlidingWindowRateLimiter({ windowMs: 60_000, maxAttempts: 3 });
  const key = '1.2.3.4';
  const t0 = 1_000_000;

  assert.equal(limiter.record(key, t0).allowed, true);
  assert.equal(limiter.record(key, t0 + 100).allowed, true);
  assert.equal(limiter.record(key, t0 + 200).allowed, true);

  const blocked = limiter.record(key, t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  assert.equal(limiter.check(key, t0 + 60_001).allowed, true);

  limiter.record(key, t0 + 60_002);
  limiter.reset(key);
  assert.equal(limiter.check(key, t0 + 60_003).remaining, 3);
});

test('Order confirmation challenge is single-use and cancel token binds strictly to order number', () => {
  const secret = 'challenge-secret-key-32-bytes-min';
  const used = new Set<string>();
  const challenge = createOrderChallenge(secret, 60_000);

  assert.match(challenge.verificationCode, /^\d{4}$/);

  // Wrong code fails without consuming nonce
  assert.equal(
    verifyOrderChallenge({
      challengeToken: challenge.challengeToken,
      verificationCode: '0000',
      secret,
      usedNonces: used,
    }).valid,
    false
  );

  // Correct code succeeds once
  assert.equal(
    verifyOrderChallenge({
      challengeToken: challenge.challengeToken,
      verificationCode: challenge.verificationCode,
      secret,
      usedNonces: used,
    }).valid,
    true
  );

  // Replay fails
  assert.equal(
    verifyOrderChallenge({
      challengeToken: challenge.challengeToken,
      verificationCode: challenge.verificationCode,
      secret,
      usedNonces: used,
    }).valid,
    false
  );

  const cancelToken = createOrderCancelToken('CM-4821', secret, 60_000);
  assert.equal(verifyOrderCancelToken(cancelToken, 'CM-4821', secret), true);
  assert.equal(verifyOrderCancelToken(cancelToken, 'CM-9999', secret), false);
  assert.equal(
    verifyOrderCancelToken(createOrderCancelToken('CM-4821', secret, -1000), 'CM-4821', secret),
    false
  );
});
