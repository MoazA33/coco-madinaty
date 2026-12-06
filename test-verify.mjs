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

  // Test admin verify
  const verifyRes = await fetch('http://localhost:3000/api/admin/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfData.csrfToken,
    },
    credentials: 'include',
    body: JSON.stringify({ password: 'Coco@2026' }),
  });

  console.log('Verify status:', verifyRes.status);
  const verifyData = await verifyRes.json();
  console.log('Verify response:', verifyData);

  child.kill();
  process.exit(verifyData.ok ? 0 : 1);
} catch (err) {
  console.error('Error:', err);
  child.kill();
  process.exit(1);
}