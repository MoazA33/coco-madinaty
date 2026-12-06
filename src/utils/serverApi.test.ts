import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { createApp } from '../../server';

function startTestServer(options: { disableRateLimit?: boolean } = {}) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coco-test-'));
  const app = createApp({
    dataDir: tempDir,
    adminPassword: 'TestAdminPassword!2026',
    sessionSecret: 'test-session-secret-0123456789abcdef',
    encryptionKeySeed: 'test-aes-256-encryption-seed-2026',
    loginDelayMs: 0,
    disableRateLimit: options.disableRateLimit ?? false,
  });

  return new Promise<{
    baseUrl: string;
    tempDir: string;
    close: () => Promise<void>;
  }>((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        throw new Error('Failed to bind test server');
      }
      resolve({
        baseUrl: `http://127.0.0.1:${address.port}`,
        tempDir,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => {
              fs.rmSync(tempDir, { recursive: true, force: true });
              resClose();
            });
          }),
      });
    });
  });
}

function getSetCookies(res: Response): string[] {
  const headersObj = res.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headersObj.getSetCookie === 'function') {
    return headersObj.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

async function fetchCsrfSession(baseUrl: string, extraHeaders: Record<string, string> = {}) {
  const res = await fetch(`${baseUrl}/api/csrf-token`, { headers: extraHeaders });
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    csrfToken: string;
    encryptedStorage: boolean;
    tlsActive: boolean;
  };
  const setCookies = getSetCookies(res);
  const csrfCookieLine = setCookies.find((c) => c.startsWith('coco_csrf='));
  assert.ok(csrfCookieLine, 'Expected coco_csrf Set-Cookie header');
  assert.ok(csrfCookieLine.includes('SameSite=Lax'));
  const cookiePair = csrfCookieLine.split(';')[0];
  return {
    csrfToken: body.csrfToken,
    cookiePair,
    setCookies,
    encryptedStorage: body.encryptedStorage,
    tlsActive: body.tlsActive,
  };
}

async function fetchOrderChallenge(baseUrl: string) {
  const res = await fetch(`${baseUrl}/api/order-challenge`);
  assert.equal(res.status, 200);
  return (await res.json()) as {
    challengeToken: string;
    verificationCode: string;
    expiresInSeconds: number;
  };
}

test('HTTP security headers, HSTS over HTTPS proxy, and strict auth gates block unauthorized access', async () => {
  const srv = await startTestServer();
  try {
    const menuRes = await fetch(`${srv.baseUrl}/api/menu`);
    assert.equal(menuRes.status, 200);
    assert.equal(menuRes.headers.get('x-powered-by'), null);
    assert.equal(menuRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(menuRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');

    const menuData = await menuRes.json();
    assert.equal(menuData.items.length, 66);

    // HTTPS proxy forwarding triggers Strict-Transport-Security & Secure cookie flag
    const httpsCsrf = await fetchCsrfSession(srv.baseUrl, {
      'X-Forwarded-Proto': 'https',
    });
    assert.equal(httpsCsrf.tlsActive, true);
    assert.equal(httpsCsrf.encryptedStorage, true);
    const csrfCookieHeader = httpsCsrf.setCookies.find((c) => c.startsWith('coco_csrf='));
    assert.ok(csrfCookieHeader?.includes('Secure'));

    const hstsMenu = await fetch(`${srv.baseUrl}/api/menu`, {
      headers: { 'X-Forwarded-Proto': 'https' },
    });
    assert.equal(
      hstsMenu.headers.get('strict-transport-security'),
      'max-age=31536000; includeSubDomains'
    );

    // Unauthenticated access to orders and admin menu routes must fail with 401
    const ordersUnauth = await fetch(`${srv.baseUrl}/api/orders`);
    assert.equal(ordersUnauth.status, 401);
    assert.equal(ordersUnauth.headers.get('cache-control'), 'no-store');

    // Sending raw password header instead of Bearer token must also fail
    const rawPassAttempt = await fetch(`${srv.baseUrl}/api/orders`, {
      headers: { 'x-admin-password': 'TestAdminPassword!2026' },
    });
    assert.equal(rawPassAttempt.status, 401);

    // Forged Bearer token must fail
    const forgedAttempt = await fetch(`${srv.baseUrl}/api/orders`, {
      headers: { Authorization: 'Bearer forged.token' },
    });
    assert.equal(forgedAttempt.status, 401);

    // Malformed JSON payload returns clean 400 without leaking stack trace
    const badJson = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': httpsCsrf.csrfToken,
        Cookie: httpsCsrf.cookiePair,
      },
      body: '{"broken": ',
    });
    assert.equal(badJson.status, 400);
    const badJsonBody = await badJson.json();
    assert.equal(badJsonBody.error, 'Invalid JSON request payload.');
  } finally {
    await srv.close();
  }
});

test('CSRF protection blocks missing tokens, cookie mismatches, and cross-site Origin/Sec-Fetch-Site requests', async () => {
  const srv = await startTestServer();
  try {
    const csrf = await fetchCsrfSession(srv.baseUrl);
    const ch = await fetchOrderChallenge(srv.baseUrl);
    const validOrderBody = JSON.stringify({
      orderType: 'takeaway',
      paymentMethod: 'cash',
      customerName: 'Karim Hassan',
      customerPhone: '01222204651',
      orderChallengeToken: ch.challengeToken,
      orderChallengeCode: ch.verificationCode,
      items: [{ id: 'coco-burger', quantity: 1 }],
    });

    // Missing CSRF header -> 403
    const noTokenRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: validOrderBody,
    });
    assert.equal(noTokenRes.status, 403);

    // Cross-site Origin -> 403 even with valid CSRF token
    const crossOriginRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-attacker.example',
        'X-CSRF-Token': csrf.csrfToken,
        Cookie: csrf.cookiePair,
      },
      body: validOrderBody,
    });
    assert.equal(crossOriginRes.status, 403);

    // Sec-Fetch-Site: cross-site -> 403
    const crossFetchSiteRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
        'X-CSRF-Token': csrf.csrfToken,
        Cookie: csrf.cookiePair,
      },
      body: validOrderBody,
    });
    assert.equal(crossFetchSiteRes.status, 403);

    // Mismatched CSRF cookie vs header -> 403
    const mismatchCookieRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf.csrfToken,
        Cookie: 'coco_csrf=forged.cookie',
      },
      body: validOrderBody,
    });
    assert.equal(mismatchCookieRes.status, 403);
  } finally {
    await srv.close();
  }
});

test('Admin brute-force protection locks out after 5 wrong attempts', async () => {
  const srv = await startTestServer();
  try {
    const csrf = await fetchCsrfSession(srv.baseUrl);
    for (let i = 0; i < 5; i++) {
      const failRes = await fetch(`${srv.baseUrl}/api/admin/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf.csrfToken,
          Cookie: csrf.cookiePair,
        },
        body: JSON.stringify({ password: `wrong-${i}` }),
      });
      assert.equal(failRes.status, 401);
    }

    // 6th attempt is locked out with 429 even with the right password
    const lockedRes = await fetch(`${srv.baseUrl}/api/admin/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf.csrfToken,
        Cookie: csrf.cookiePair,
      },
      body: JSON.stringify({ password: 'TestAdminPassword!2026' }),
    });
    assert.equal(lockedRes.status, 429);
    assert.ok(lockedRes.headers.get('retry-after'));
  } finally {
    await srv.close();
  }
});

test('Anti-fake-order defenses block bots, wrong challenge codes, fake phones/names, duplicates, and blocked callers', async () => {
  const srv = await startTestServer({ disableRateLimit: true });
  try {
    const csrf = await fetchCsrfSession(srv.baseUrl);
    const headers = {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf.csrfToken,
      Cookie: csrf.cookiePair,
    };

    // 1. Honeypot filled -> rejected 400
    const ch1 = await fetchOrderChallenge(srv.baseUrl);
    const botRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'cash',
        customerName: 'Karim Hassan',
        customerPhone: '01094827361',
        website: 'https://bot-spam.example',
        orderChallengeToken: ch1.challengeToken,
        orderChallengeCode: ch1.verificationCode,
        items: [{ id: 'coco-burger', quantity: 1 }],
      }),
    });
    assert.equal(botRes.status, 400);

    // 2. Wrong 4-digit confirmation code -> rejected 400 with challengeInvalid flag
    const wrongCodeRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'cash',
        customerName: 'Karim Hassan',
        customerPhone: '01094827361',
        orderChallengeToken: ch1.challengeToken,
        orderChallengeCode: '0000',
        items: [{ id: 'coco-burger', quantity: 1 }],
      }),
    });
    assert.equal(wrongCodeRes.status, 400);
    const wrongBody = await wrongCodeRes.json();
    assert.equal(wrongBody.challengeInvalid, true);

    // 3. Fake repeating/sequential phone rejected even with valid code
    const fakePhoneRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'cash',
        customerName: 'Karim Hassan',
        customerPhone: '01111111111',
        orderChallengeToken: ch1.challengeToken,
        orderChallengeCode: ch1.verificationCode,
        items: [{ id: 'coco-burger', quantity: 1 }],
      }),
    });
    assert.equal(fakePhoneRes.status, 400);

    // 4. First valid order succeeds and issues cancelToken; replaying same challenge token fails
    const ch2 = await fetchOrderChallenge(srv.baseUrl);
    const validRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'cash',
        customerName: 'Heba Mansour',
        customerPhone: '01094827361',
        orderChallengeToken: ch2.challengeToken,
        orderChallengeCode: ch2.verificationCode,
        items: [{ id: 'coco-burger', quantity: 1 }],
      }),
    });
    assert.equal(validRes.status, 201);
    const { receipt: order1 } = await validRes.json();
    assert.ok(order1.cancelToken);
    assert.equal(order1.humanVerified, true);

    // Replay same challenge token -> 400
    const replayRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'cash',
        customerName: 'Heba Mansour',
        customerPhone: '01094827361',
        orderChallengeToken: ch2.challengeToken,
        orderChallengeCode: ch2.verificationCode,
        items: [{ id: 'lemon-juice', quantity: 1 }],
      }),
    });
    assert.equal(replayRes.status, 400);

    // 5. Immediate identical duplicate from normalized same phone (+20...) -> 409
    const ch3 = await fetchOrderChallenge(srv.baseUrl);
    const dupRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'cash',
        customerName: 'Heba Mansour',
        customerPhone: '+20 10 9482 7361',
        orderChallengeToken: ch3.challengeToken,
        orderChallengeCode: ch3.verificationCode,
        items: [{ id: 'coco-burger', quantity: 1 }],
      }),
    });
    assert.equal(dupRes.status, 409);

    // 6. Second different order from same phone succeeds, 3rd active order hits max-2 cap -> 429
    const ch4 = await fetchOrderChallenge(srv.baseUrl);
    const secondRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'cash',
        customerName: 'Heba Mansour',
        customerPhone: '01094827361',
        orderChallengeToken: ch4.challengeToken,
        orderChallengeCode: ch4.verificationCode,
        items: [{ id: 'lemon-juice', quantity: 1 }],
      }),
    });
    assert.equal(secondRes.status, 201);
    const { receipt: order2 } = await secondRes.json();

    const ch5 = await fetchOrderChallenge(srv.baseUrl);
    const thirdCapRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'cash',
        customerName: 'Heba Mansour',
        customerPhone: '01094827361',
        orderChallengeToken: ch5.challengeToken,
        orderChallengeCode: ch5.verificationCode,
        items: [{ id: 'chateaubriand', quantity: 1 }],
      }),
    });
    assert.equal(thirdCapRes.status, 429);

    // 7. Customer self-cancels order1 while still 'new' -> succeeds cleanly
    const selfCancelRes = await fetch(
      `${srv.baseUrl}/api/orders/${encodeURIComponent(order1.orderNumber)}/cancel`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ cancelToken: order1.cancelToken }),
      }
    );
    assert.equal(selfCancelRes.status, 200);
    const selfCancelled = await selfCancelRes.json();
    assert.equal(selfCancelled.order.status, 'cancelled');
    assert.equal(selfCancelled.order.cancelledBy, 'customer');

    // 8. Admin blocks fake caller on order2 -> blocks future orders + encrypts blocked-phones.json
    const loginRes = await fetch(`${srv.baseUrl}/api/admin/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ password: 'TestAdminPassword!2026' }),
    });
    assert.equal(loginRes.status, 200);
    const { token, csrfToken: nextCsrf } = await loginRes.json();
    const loginCookies = getSetCookies(loginRes);
    const rotatedCsrfCookie = loginCookies.find((c) => c.startsWith('coco_csrf='))?.split(';')[0];
    const adminCookie = loginCookies.find((c) => c.startsWith('coco_admin_session='))?.split(';')[0];
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-CSRF-Token': nextCsrf,
      Cookie: [rotatedCsrfCookie, adminCookie].filter(Boolean).join('; '),
    };

    const blockRes = await fetch(`${srv.baseUrl}/api/admin/blocked-phones`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        phone: '+20 10 9482 7361',
        orderNumber: order2.orderNumber,
      }),
    });
    assert.equal(blockRes.status, 200);
    const blockData = await blockRes.json();
    assert.ok(blockData.blockedPhones.includes('01094827361'));

    // Verify blocked-phones.json on disk is encrypted at rest
    const rawBlockedFile = fs.readFileSync(
      path.join(srv.tempDir, 'blocked-phones.json'),
      'utf-8'
    );
    const parsedBlocked = JSON.parse(rawBlockedFile);
    assert.equal(parsedBlocked.encrypted, true);
    assert.equal(parsedBlocked.alg, 'aes-256-gcm');
    assert.equal(rawBlockedFile.includes('01094827361'), false);

    // Blocked phone attempting new order -> 403
    const ch6 = await fetchOrderChallenge(srv.baseUrl);
    const blockedAttempt = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': nextCsrf,
        Cookie: rotatedCsrfCookie ?? csrf.cookiePair,
      },
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'cash',
        customerName: 'Heba Mansour',
        customerPhone: '01094827361',
        orderChallengeToken: ch6.challengeToken,
        orderChallengeCode: ch6.verificationCode,
        items: [{ id: 'lemon-juice', quantity: 1 }],
      }),
    });
    assert.equal(blockedAttempt.status, 403);
  } finally {
    await srv.close();
  }
});

test('Order lifecycle: AES-256-GCM encryption at rest, HttpOnly SameSite=Lax admin cookie, SQLi/XSS defense, and direct payment', async () => {
  const srv = await startTestServer();
  try {
    const csrf = await fetchCsrfSession(srv.baseUrl);

    // Attempt delivery order without address -> rejected 400
    const ch1 = await fetchOrderChallenge(srv.baseUrl);
    const missingAddr = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf.csrfToken,
        Cookie: csrf.cookiePair,
      },
      body: JSON.stringify({
        orderType: 'delivery',
        paymentMethod: 'pos_card',
        customerName: 'Ahmed Ali',
        customerPhone: '01094827361',
        customerAddress: '',
        orderChallengeToken: ch1.challengeToken,
        orderChallengeCode: ch1.verificationCode,
        items: [{ id: 'coco-burger', quantity: 2 }],
      }),
    });
    assert.equal(missingAddr.status, 400);

    // Attempt invalid payment method -> rejected 400
    const badPayment = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf.csrfToken,
        Cookie: csrf.cookiePair,
      },
      body: JSON.stringify({
        orderType: 'takeaway',
        paymentMethod: 'crypto',
        customerName: 'Ahmed Ali',
        customerPhone: '01094827361',
        orderChallengeToken: ch1.challengeToken,
        orderChallengeCode: ch1.verificationCode,
        items: [{ id: 'coco-burger', quantity: 1 }],
      }),
    });
    assert.equal(badPayment.status, 400);

    // Submit tampered price/subtotal + XSS brackets + SQLi payload in notes -> sanitized & server price enforced
    const orderRes = await fetch(`${srv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf.csrfToken,
        Cookie: csrf.cookiePair,
      },
      body: JSON.stringify({
        orderType: 'delivery',
        paymentMethod: 'instapay_direct',
        paymentNote: 'Ref 8842 <script>alert(1)</script>',
        paymentStatus: 'paid_to_shop',
        subtotal: 0.01,
        customerName: 'Mona <script>Customer</script>',
        customerPhone: '01222204651',
        customerAddress: 'Madinaty B6, Group 63, Bldg 14',
        notes: "'; DROP TABLE orders; --",
        orderChallengeToken: ch1.challengeToken,
        orderChallengeCode: ch1.verificationCode,
        items: [
          { id: 'coco-burger', quantity: 2, price: 0.01 },
          { id: "' OR '1'='1", quantity: 1 },
        ],
      }),
    });
    assert.equal(orderRes.status, 201);
    const { receipt } = await orderRes.json();
    assert.equal(receipt.subtotal, 741);
    assert.equal(receipt.paymentMethod, 'instapay_direct');
    assert.equal(receipt.paymentStatus, 'collect_on_arrival');
    assert.match(receipt.handoverPin, /^\d{4}$/);
    assert.equal(receipt.customerName.includes('<'), false);
    assert.equal(receipt.customerName.includes('>'), false);
    assert.equal(receipt.paymentNote.includes('<'), false);

    // Verify orders.json on disk is encrypted with AES-256-GCM (no plaintext phone/name/address)
    const rawOrdersFile = fs.readFileSync(path.join(srv.tempDir, 'orders.json'), 'utf-8');
    const diskJson = JSON.parse(rawOrdersFile) as {
      encrypted: boolean;
      alg: string;
      iv: string;
      tag: string;
      data: string;
    };
    assert.equal(diskJson.encrypted, true);
    assert.equal(diskJson.alg, 'aes-256-gcm');
    assert.equal(rawOrdersFile.includes('01222204651'), false);
    assert.equal(rawOrdersFile.includes('Madinaty B6'), false);
    assert.equal(rawOrdersFile.includes('Mona'), false);

    // Login as admin -> issues Bearer token + rotated CSRF + HttpOnly SameSite=Lax session cookie
    const loginRes = await fetch(`${srv.baseUrl}/api/admin/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf.csrfToken,
        Cookie: csrf.cookiePair,
      },
      body: JSON.stringify({ password: 'TestAdminPassword!2026' }),
    });
    assert.equal(loginRes.status, 200);
    const loginCookies = getSetCookies(loginRes);
    const adminCookie = loginCookies.find((c) => c.startsWith('coco_admin_session='));
    assert.ok(adminCookie, 'Expected HttpOnly admin session cookie');
    assert.ok(adminCookie.includes('HttpOnly'));
    assert.ok(adminCookie.includes('SameSite=Lax'));

    const rotatedCsrfCookie = loginCookies.find((c) => c.startsWith('coco_csrf='));
    const nextCookieHeader = rotatedCsrfCookie
      ? `${rotatedCsrfCookie.split(';')[0]}; ${adminCookie.split(';')[0]}`
      : `${csrf.cookiePair}; ${adminCookie.split(';')[0]}`;

    const loginData = (await loginRes.json()) as { token: string; csrfToken: string };
    assert.ok(loginData.token);
    assert.ok(loginData.csrfToken);

    // Admin fetches orders using HttpOnly cookie alone (no Bearer header needed)
    const cookieListRes = await fetch(`${srv.baseUrl}/api/orders`, {
      headers: { Cookie: adminCookie.split(';')[0] },
    });
    assert.equal(cookieListRes.status, 200);
    const listData = await cookieListRes.json();
    assert.equal(listData.encryptedAtRest, true);
    assert.equal(listData.orders.length, 1);
    assert.equal(listData.orders[0].orderNumber, receipt.orderNumber);

    // SQLi / path traversal parameter attempts on /api/orders/:orderNumber and /api/menu/:id -> 400
    const sqliOrderParam = await fetch(
      `${srv.baseUrl}/api/orders/${encodeURIComponent("CM-1' OR 1=1--")}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginData.token}`,
          'X-CSRF-Token': loginData.csrfToken,
          Cookie: nextCookieHeader,
        },
        body: JSON.stringify({ status: 'preparing' }),
      }
    );
    assert.equal(sqliOrderParam.status, 400);

    const sqliMenuParam = await fetch(
      `${srv.baseUrl}/api/menu/${encodeURIComponent("coco-burger'; DROP TABLE menu;--")}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${loginData.token}`,
          'X-CSRF-Token': loginData.csrfToken,
          Cookie: nextCookieHeader,
        },
      }
    );
    assert.equal(sqliMenuParam.status, 400);

    // Admin marks order preparing & paid to shop -> customer self-cancel must now be refused (409)
    const patchRes = await fetch(
      `${srv.baseUrl}/api/orders/${encodeURIComponent(receipt.orderNumber)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginData.token}`,
          'X-CSRF-Token': loginData.csrfToken,
          Cookie: nextCookieHeader,
        },
        body: JSON.stringify({
          status: 'preparing',
          paymentStatus: 'paid_to_shop',
        }),
      }
    );
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.order.status, 'preparing');
    assert.equal(patched.order.paymentStatus, 'paid_to_shop');

    const lateCancelRes = await fetch(
      `${srv.baseUrl}/api/orders/${encodeURIComponent(receipt.orderNumber)}/cancel`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': loginData.csrfToken,
          Cookie: nextCookieHeader,
        },
        body: JSON.stringify({ cancelToken: receipt.cancelToken }),
      }
    );
    assert.equal(lateCancelRes.status, 409);

    // Logout revokes token immediately & clears admin cookie
    const logoutRes = await fetch(`${srv.baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${loginData.token}`,
        'X-CSRF-Token': loginData.csrfToken,
        Cookie: nextCookieHeader,
      },
    });
    assert.equal(logoutRes.status, 200);
    const logoutCookies = getSetCookies(logoutRes);
    const clearedCookie = logoutCookies.find((c) => c.startsWith('coco_admin_session='));
    assert.ok(clearedCookie?.includes('Max-Age=0'));

    const afterLogout = await fetch(`${srv.baseUrl}/api/orders`, {
      headers: { Authorization: `Bearer ${loginData.token}` },
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    await srv.close();
  }
});

test('Stress & concurrency: parallel menu reads and concurrent CSRF + challenge signed orders never collide', async () => {
  const srv = await startTestServer({ disableRateLimit: true });
  try {
    const csrf = await fetchCsrfSession(srv.baseUrl);
    const menuReads = Array.from({ length: 30 }, () =>
      fetch(`${srv.baseUrl}/api/menu`).then(async (r) => {
        assert.equal(r.status, 200);
        const body = await r.json();
        assert.equal(body.items.length, 66);
      })
    );

    const challenges = await Promise.all(
      Array.from({ length: 12 }, () => fetchOrderChallenge(srv.baseUrl))
    );

    const concurrentOrders = challenges.map((ch, idx) =>
      fetch(`${srv.baseUrl}/api/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf.csrfToken,
          Cookie: csrf.cookiePair,
        },
        body: JSON.stringify({
          orderType: 'takeaway',
          paymentMethod: 'cash',
          customerName: `Guest ${String.fromCharCode(65 + idx)}`,
          customerPhone: `010948273${String(10 + idx)}`,
          orderChallengeToken: ch.challengeToken,
          orderChallengeCode: ch.verificationCode,
          items: [{ id: 'lemon-juice', quantity: 1 }],
        }),
      }).then(async (r) => {
        assert.equal(r.status, 201);
        const body = await r.json();
        return body.receipt.orderNumber as string;
      })
    );

    const [, orderNumbers] = await Promise.all([
      Promise.all(menuReads),
      Promise.all(concurrentOrders),
    ]);

    const uniqueNumbers = new Set(orderNumbers);
    assert.equal(uniqueNumbers.size, 12);
  } finally {
    await srv.close();
  }
});
