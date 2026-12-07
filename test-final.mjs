import { spawn } from 'child_process';

async function waitForServer(url, timeout = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // Server not ready yet
    }
    await new Promise(r => setTimeout(r, 500));
  }
  return false;
}

const child = spawn('cmd', ['/c', 'set PATH=C:\\Program Files\\nodejs;%PATH% && cd /d C:\\Users\\Mona\\Desktop\\برمجة\\ai studio && set NODE_ENV=production && node --import tsx server.ts'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: true,
  timeout: 60000
});

let serverReady = false;
child.stdout.on('data', (data) => {
  const msg = data.toString().trim();
  console.log('[server stdout]', msg);
  if (msg.includes('server listening') || msg.includes('Coco Restaurants Madinaty server listening')) {
    serverReady = true;
  }
});
child.stderr.on('data', (data) => {
  console.log('[server stderr]', data.toString().trim());
});

child.on('close', (code) => {
  console.log('Server process exited with code:', code);
});

console.log('\n=== Testing exact CartDrawer fetchWithCsrf sequence with NODE_ENV=production ===\n');

// Wait for server to be ready
const serverOk = await waitForServer('http://localhost:3000/api/menu', 30000);
if (!serverOk) {
  console.error('Server did not start in time');
  child.kill();
  process.exit(1);
}
console.log('Server is ready!\n');

try {
  // STEP 1: Test with challenge (what CartDrawer does)
  console.log('STEP 1: POST /api/orders with challenge (simulating CartDrawer)');

  // First, get order challenge
  const challengeRes = await fetch('http://localhost:3000/api/order-challenge', {
    credentials: 'same-origin',
  });
  const challengeData = await challengeRes.json();
  console.log('  Challenge:', challengeData);

  // Get CSRF token first
  const csrfRes = await fetch('http://localhost:3000/api/csrf-token', {
    credentials: 'same-origin',
  });
  const csrfData = await csrfRes.json();
  const csrfToken = csrfData.csrfToken;
  console.log('  CSRF Token:', csrfToken);

  const orderRes = await fetch('http://localhost:3000/api/orders', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'x-csrf-token': csrfToken,
    },
    body: JSON.stringify({
      orderType: 'delivery',
      paymentMethod: 'cash',
      customerName: 'Test User',
      customerPhone: '01098765433',
      customerAddress: 'Madinaty B6, Group 63, Building 12, Apt 4',
      notes: '',
      website: '',
      orderChallengeToken: challengeData.challengeToken,
      orderChallengeCode: challengeData.verificationCode,
      items: [{ id: 'coco-burger', quantity: 1 }],
    }),
  });

  const orderData = await orderRes.json();
  console.log('  Status:', orderRes.status);
  console.log('  Response:', JSON.stringify(orderData).slice(0, 500));

  // STEP 2: Test with Origin/Referer headers like Railway production
  console.log('\nSTEP 2: POST /api/orders with Railway-like Origin/Referer headers');

  // Get new challenge for second order
  const challengeRes2 = await fetch('http://localhost:3000/api/order-challenge', {
    credentials: 'same-origin',
  });
  const challengeData2 = await challengeRes2.json();
  console.log('  Challenge:', challengeData2);

  // Get CSRF token for second order
  const csrfRes2 = await fetch('http://localhost:3000/api/csrf-token', {
    credentials: 'same-origin',
  });
  const csrfData2 = await csrfRes2.json();
  const csrfToken2 = csrfData2.csrfToken;
  console.log('  CSRF Token:', csrfToken2);

  const orderRes2 = await fetch('http://localhost:3000/api/orders', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'x-csrf-token': csrfToken2,
      'Origin': 'https://coco-madinaty-production.up.railway.app',
      'Referer': 'https://coco-madinaty-production.up.railway.app/',
    },
    body: JSON.stringify({
      orderType: 'delivery',
      paymentMethod: 'cash',
      customerName: 'Test User Railway',
      customerPhone: '01098765433',
      customerAddress: 'Madinaty B6, Group 63, Building 12, Apt 5',
      notes: '',
      website: '',
      orderChallengeToken: challengeData2.challengeToken,
      orderChallengeCode: challengeData2.verificationCode,
      items: [{ id: 'coco-burger', quantity: 1 }],
    }),
  });

  const orderData2 = await orderRes2.json();
  console.log('  Status:', orderRes2.status);
  console.log('  Response:', JSON.stringify(orderData2).slice(0, 500));

  child.kill();
  const success = orderRes.status === 201 && orderRes2.status === 201;
  console.log('\n=== RESULT:', success ? '✅ BOTH TESTS PASSED (201)' : '❌ STILL FAILING', '===');
  process.exit(success ? 0 : 1);
} catch (err) {
  console.error('Error:', err);
  child.kill();
  process.exit(1);
}