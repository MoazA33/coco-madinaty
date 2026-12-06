import { spawn } from 'child_process';
import http from 'http';

const BASE_URL = 'http://localhost:3000';
const CONCURRENT = 50;
const DURATION_MS = 10000;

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

async function runLoadTest() {
  console.log('🚀 Starting load test...');
  console.log(`   Target: ${BASE_URL}`);
  console.log(`   Concurrency: ${CONCURRENT}`);
  console.log(`   Duration: ${DURATION_MS / 1000}s`);
  console.log('');

  // Start the server using tsx (development mode)
  console.log('📦 Starting server with tsx...');
  const server = spawn('node', ['--import', 'tsx', 'server.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let serverOutput = '';
  server.stdout.on('data', (data) => {
    serverOutput += data.toString();
    console.log(`   [server] ${data.toString().trim()}`);
  });
  server.stderr.on('data', (data) => {
    console.error(`   [server error] ${data.toString().trim()}`);
  });

  // Wait for server to be ready
  const ready = await waitForServer(`${BASE_URL}/api/menu`);
  if (!ready) {
    console.error('❌ Server failed to start in time');
    server.kill();
    process.exit(1);
  }

  console.log('✅ Server ready, starting load test...\n');

  const results = {
    total: 0,
    success: 0,
    errors: 0,
    latencies: [],
    endpoints: {
      menu: { total: 0, success: 0, latencies: [] },
      offers: { total: 0, success: 0, latencies: [] },
      orders: { total: 0, success: 0, latencies: [] },
    }
  };

  const startTime = Date.now();
  let running = true;

  // Get CSRF token first
  let csrfToken = '';
  try {
    const csrfRes = await fetch(`${BASE_URL}/api/csrf-token`, { credentials: 'include' });
    const csrfData = await csrfRes.json();
    csrfToken = csrfData.csrfToken;
    console.log('🔐 Got CSRF token');
  } catch (e) {
    console.warn('⚠️ Could not get CSRF token, orders may fail');
  }

  // Get order challenge
  let challengeToken = '';
  let verificationCode = '';
  try {
    const challengeRes = await fetch(`${BASE_URL}/api/order-challenge`);
    const challengeData = await challengeRes.json();
    challengeToken = challengeData.challengeToken;
    verificationCode = challengeData.verificationCode;
    console.log('🔢 Got order challenge');
  } catch (e) {
    console.warn('⚠️ Could not get order challenge');
  }

  const sampleOrder = {
    orderType: 'takeaway',
    paymentMethod: 'cash',
    customerName: 'Load Test User',
    customerPhone: '01012345678',
    customerAddress: 'Test Address',
    notes: '',
    website: '',
    orderChallengeToken: challengeToken,
    orderChallengeCode: verificationCode,
    items: [{ id: 'coco-burger', quantity: 1 }]
  };

  function makeRequest(endpoint, options = {}) {
    const reqStart = Date.now();
    return fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'x-csrf-token': csrfToken,
        ...(options.headers || {})
      },
      credentials: 'include'
    }).then(res => {
      const latency = Date.now() - reqStart;
      results.total++;
      results.latencies.push(latency);
      if (res.ok) results.success++;
      else results.errors++;
      return res.json().catch(() => ({}));
    }).catch(err => {
      const latency = Date.now() - reqStart;
      results.total++;
      results.errors++;
      results.latencies.push(latency);
      return { error: err.message };
    });
  }

  // Worker function for each concurrent connection
  async function worker() {
    while (running) {
      // GET /api/menu
      await makeRequest('/api/menu');
      results.endpoints.menu.total++;
      if (results.latencies[results.latencies.length - 1] < 10000) {
        results.endpoints.menu.success++;
        results.endpoints.menu.latencies.push(results.latencies[results.latencies.length - 1]);
      }

      // GET /api/offers
      await makeRequest('/api/offers');
      results.endpoints.offers.total++;
      if (results.latencies[results.latencies.length - 1] < 10000) {
        results.endpoints.offers.success++;
        results.endpoints.offers.latencies.push(results.latencies[results.latencies.length - 1]);
      }

      // POST /api/orders (with lower frequency to not overwhelm)
      if (Math.random() < 0.3) {
        await makeRequest('/api/orders', {
          method: 'POST',
          body: JSON.stringify(sampleOrder)
        });
        results.endpoints.orders.total++;
        if (results.latencies[results.latencies.length - 1] < 10000) {
          results.endpoints.orders.success++;
          results.endpoints.orders.latencies.push(results.latencies[results.latencies.length - 1]);
        }
      }

      // Small delay to avoid tight loop
      await new Promise(r => setTimeout(r, Math.random() * 50));
    }
  }

  // Start workers
  const workers = Array.from({ length: CONCURRENT }, () => worker());

  // Run for duration
  await new Promise(r => setTimeout(r, DURATION_MS));
  running = false;

  // Wait for in-flight requests
  await Promise.allSettled(workers);

  // Stop server
  server.kill('SIGTERM');
  await new Promise(r => setTimeout(r, 500));

  // Calculate statistics
  function stats(latencies) {
    if (latencies.length === 0) return { avg: 0, p50: 0, p95: 0, p99: 0, min: 0, max: 0 };
    const sorted = [...latencies].sort((a, b) => a - b);
    return {
      avg: sorted.reduce((a, b) => a + b, 0) / sorted.length,
      p50: sorted[Math.floor(sorted.length * 0.5)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)],
      min: sorted[0],
      max: sorted[sorted.length - 1],
    };
  }

  const elapsed = (Date.now() - startTime) / 1000;
  const overall = stats(results.latencies);
  const menuStats = stats(results.endpoints.menu.latencies);
  const offersStats = stats(results.endpoints.offers.latencies);
  const ordersStats = stats(results.endpoints.orders.latencies);

  console.log('\n📊 LOAD TEST RESULTS');
  console.log('='.repeat(60));
  console.log(`Duration: ${elapsed.toFixed(1)}s`);
  console.log(`Total Requests: ${results.total}`);
  console.log(`Successful: ${results.success} (${((results.success / results.total) * 100).toFixed(1)}%)`);
  console.log(`Errors: ${results.errors} (${((results.errors / results.total) * 100).toFixed(1)}%)`);
  console.log(`Throughput: ${(results.total / elapsed).toFixed(1)} req/s`);
  console.log('');
  console.log('Overall Latency:');
  console.log(`  Avg: ${overall.avg.toFixed(1)}ms | P50: ${overall.p50}ms | P95: ${overall.p95}ms | P99: ${overall.p99}ms | Min: ${overall.min}ms | Max: ${overall.max}ms`);
  console.log('');
  console.log('By Endpoint:');
  console.log(`  GET /api/menu:`);
  console.log(`    Requests: ${results.endpoints.menu.total} | Success: ${results.endpoints.menu.success} | Throughput: ${(results.endpoints.menu.total / elapsed).toFixed(1)} req/s`);
  console.log(`    Latency - Avg: ${menuStats.avg.toFixed(1)}ms | P50: ${menuStats.p50}ms | P95: ${menuStats.p95}ms | P99: ${menuStats.p99}ms`);
  console.log(`  GET /api/offers:`);
  console.log(`    Requests: ${results.endpoints.offers.total} | Success: ${results.endpoints.offers.success} | Throughput: ${(results.endpoints.offers.total / elapsed).toFixed(1)} req/s`);
  console.log(`    Latency - Avg: ${offersStats.avg.toFixed(1)}ms | P50: ${offersStats.p50}ms | P95: ${offersStats.p95}ms | P99: ${offersStats.p99}ms`);
  console.log(`  POST /api/orders:`);
  console.log(`    Requests: ${results.endpoints.orders.total} | Success: ${results.endpoints.orders.success} | Throughput: ${(results.endpoints.orders.total / elapsed).toFixed(1)} req/s`);
  console.log(`    Latency - Avg: ${ordersStats.avg.toFixed(1)}ms | P50: ${ordersStats.p50}ms | P95: ${ordersStats.p95}ms | P99: ${ordersStats.p99}ms`);

  // Check for bottlenecks
  console.log('\n🔍 BOTTLENECK ANALYSIS:');
  if (overall.p99 > 1000) console.log('  ⚠️ P99 latency > 1s - potential bottleneck under load');
  if (overall.avg > 200) console.log('  ⚠️ Average latency > 200ms - consider caching optimization');
  if (results.errors / results.total > 0.05) console.log('  ⚠️ Error rate > 5% - investigate failures');
  if (menuStats.p95 > 500) console.log('  ⚠️ Menu endpoint P95 > 500ms');
  if (offersStats.p95 > 500) console.log('  ⚠️ Offers endpoint P95 > 500ms');
  if (ordersStats.p95 > 1000) console.log('  ⚠️ Orders endpoint P95 > 1s - challenge verification may be bottleneck');
  if (overall.p99 < 500 && results.errors / results.total < 0.01) console.log('  ✅ No significant bottlenecks detected');

  console.log('='.repeat(60));
}

runLoadTest().catch(console.error);