import { spawn } from 'child_process';

// Simulate browser cookie jar behavior
let cookieJar = {};

function getCookieHeader() {
  return Object.entries(cookieJar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

// Simple cookie parsing from Set-Cookie headers
function storeCookies(res) {
  const setCookieHeaders = res.headers.getSetCookie?.() || [];
  for (const header of setCookieHeaders) {
    const [nameValue] = header.split(';');
    const eqIndex = nameValue.indexOf('=');
    if (eqIndex > 0) {
      const name = nameValue.slice(0, eqIndex).trim();
      const value = nameValue.slice(eqIndex + 1).trim();
      cookieJar[name] = value;
    }
  }
}

const child = spawn('cmd', ['/c', 'set PATH=C:\\Program Files\\nodejs;%PATH% && cd /d C:\\Users\\Mona\\Desktop\\برمجة\\ai studio && set NODE_ENV=production && node --import tsx server.ts'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: true,
  timeout: 30000
});

child.stdout.on('data', (data) => {
  console.log('[server stdout]', data.toString().trim());
});
child.stderr.on('data', (data) => {
  console.log('[server stderr]', data.toString().trim());
});

child.on('close', (code) => {
  console.log('Server process exited with code:', code);
});

await new Promise(r => setTimeout(r, 10000));

console.log('\n=== Simulating exact CartDrawer fetch sequence with NODE_ENV=production ===\n');

try {
  // STEP 1: GET /api/csrf-token (like CartDrawer does)
  console.log('STEP 1: GET /api/csrf-token');
  const csrfRes = await fetch('http://localhost:3000/api/csrf-token', {
    credentials: 'same-origin',
  });
  storeCookies(csrfRes);
  const csrfData = await csrfRes.json();
  console.log('  Status:', csrfRes.status);
  console.log('  Response keys:', Object.keys(csrfData));
  console.log('  csrfToken present:', !!csrfData.csrfToken);
  console.log('  data.token present:', !!csrfData.token);
  console.log('  Cookies stored:', Object.keys(cookieJar));

  // This is what CartDrawer reads - THE BUG
  const csrfToken = csrfData.token; // CartDrawer reads .token, but server returns .csrfToken!
  console.log('  CartDrawer reads csrfData.token =', csrfToken);
  console.log('  (This is undefined -> sends empty header -> CSRF error!)');

  // STEP 2: Test with what CartDrawer ACTUALLY sends (csrfData.token = undefined)
  console.log('\nSTEP 2: POST /api/orders with csrfData.token (CartDrawer current behavior)');
  const orderRes1 = await fetch('http://localhost:3000/api/orders', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'x-csrf-token': csrfToken,
      Cookie: getCookieHeader(),
    },
    body: JSON.stringify({
      orderType: 'delivery',
      paymentMethod: 'cash',
      customerName: 'Test User',
      customerPhone: '01098765431',
      customerAddress: 'Madinaty B6, Group 63, Building 12, Apt 4',
      notes: '',
      website: '',
      items: [{ id: 'coco-burger', quantity: 1 }],
    }),
  });
  const orderData1 = await orderRes1.json();
  console.log('  Status:', orderRes1.status);
  console.log('  Response:', orderData1);

  // STEP 3: Test with CORRECT csrfData.csrfToken
  console.log('\nSTEP 3: POST /api/orders with csrfData.csrfToken (correct field)');
  const orderRes2 = await fetch('http://localhost:3000/api/orders', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'x-csrf-token': csrfData.csrfToken,
      Cookie: getCookieHeader(),
    },
    body: JSON.stringify({
      orderType: 'delivery',
      paymentMethod: 'cash',
      customerName: 'Test User Two',
      customerPhone: '01098765432',
      customerAddress: 'Madinaty B6, Group 63, Building 12, Apt 5',
      notes: '',
      website: '',
      items: [{ id: 'coco-burger', quantity: 1 }],
    }),
  });
  const orderData2 = await orderRes2.json();
  console.log('  Status:', orderRes2.status);
  console.log('  Response:', JSON.stringify(orderData2).slice(0, 300));

  child.kill();
  const success = orderRes2.status === 201;
  console.log('\n=== RESULT:', success ? '✅ CORRECT FIELD WORKS (201)' : '❌ STILL FAILING', '===');
  process.exit(success ? 0 : 1);
} catch (err) {
  console.error('Error:', err);
  child.kill();
  process.exit(1);
}