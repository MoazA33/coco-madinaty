import { spawn } from 'child_process';
import http from 'http';

const child = spawn('cmd', ['/c', 'set PATH=C:\\Program Files\\nodejs;%PATH% && cd /d C:\\Users\\Mona\\Desktop\\برمجة\\ai studio && set NODE_ENV=production && node --import tsx server.ts'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: true,
  timeout: 30000
});

let output = '';
child.stdout.on('data', (data) => {
  output += data.toString();
  console.log('[stdout]', data.toString());
});
child.stderr.on('data', (data) => {
  console.log('[stderr]', data.toString());
});

child.on('close', (code) => {
  console.log('Server process exited with code:', code);
});

await new Promise(r => setTimeout(r, 10000));

console.log('--- Now testing endpoint ---');

try {
  // Get CSRF token
  const csrfRes = await fetch('http://localhost:3000/api/csrf-token', { credentials: 'include' });
  const csrfData = await csrfRes.json();
  console.log('CSRF token:', csrfData.csrfToken);

  // Get order challenge
  const challengeRes = await fetch('http://localhost:3000/api/order-challenge', { credentials: 'include' });
  const challengeData = await challengeRes.json();
  console.log('Order challenge:', challengeData);

  // Test POST /api/orders
  const verifyRes = await fetch('http://localhost:3000/api/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-csrf-token': csrfData.csrfToken,
    },
    credentials: 'include',
    body: JSON.stringify({
      orderType: 'delivery',
      paymentMethod: 'cash',
      customerName: 'Test User',
      customerPhone: '01098765431',
      customerAddress: 'Madinaty B6, Group 63, Building 12, Apt 4',
      notes: '',
      website: '',
      orderChallengeToken: challengeData.challengeToken,
      orderChallengeCode: challengeData.verificationCode,
      items: [{ id: 'coco-burger', quantity: 1 }],
    }),
  });

  console.log('Orders status:', verifyRes.status);
  const verifyData = await verifyRes.json();
  console.log('Orders response:', verifyData);

  child.kill();
  process.exit(verifyData.ok || verifyRes.status === 201 ? 0 : 1);
} catch (err) {
  console.error('Error:', err);
  child.kill();
  process.exit(1);
}