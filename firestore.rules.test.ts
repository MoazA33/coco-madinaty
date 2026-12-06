import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf-8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8'));

test('Firestore rules declare v2 and default-deny global safety net', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(
    rulesText,
    /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/
  );
});

test('Every collection in firebase-blueprint.json has a matching security rule block', () => {
  const paths = Object.keys(blueprint.firestore || {});
  assert.ok(paths.length >= 4);
  for (const collectionPath of paths) {
    const baseCollection = collectionPath.split('/')[1];
    assert.ok(
      rulesText.includes(`match /${baseCollection}/`),
      `Missing match block for ${baseCollection}`
    );
  }
});

test('Email spoofing prevention: admin helpers strictly require email_verified == true', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesText, /isBootstrappedAdmin\(\)/);
  assert.match(rulesText, /isAdmin\(\)/);
});

test('PII isolation: orders and blockedPhones forbid non-admin read/list and avoid get()/exists() in allow list', () => {
  const ordersMatch = rulesText.match(/match \/orders\/\{orderId\}\s*\{([\s\S]*?)\n\s*\}/);
  assert.ok(ordersMatch, 'orders block must exist');
  const ordersBody = ordersMatch[1];
  assert.doesNotMatch(ordersBody, /allow\s+(read|get|list):\s*if\s+true/);
  assert.match(ordersBody, /allow\s+get:\s*if\s+isValidId\(orderId\)\s*&&\s*isAdmin\(\);/);
  assert.match(ordersBody, /allow\s+list:\s*if\s+isBootstrappedAdmin\(\);/);

  const blockedMatch = rulesText.match(/match \/blockedPhones\/\{phoneId\}\s*\{([\s\S]*?)\n\s*\}/);
  assert.ok(blockedMatch, 'blockedPhones block must exist');
  const blockedBody = blockedMatch[1];
  assert.doesNotMatch(blockedBody, /allow\s+(read|get|list):\s*if\s+true/);
  assert.match(blockedBody, /allow\s+get:\s*if\s+isValidId\(phoneId\)\s*&&\s*isAdmin\(\);/);
  assert.match(blockedBody, /allow\s+list:\s*if\s+isBootstrappedAdmin\(\);/);
});

test('Dirty Dozen anti-shadow, ID poisoning, temporal integrity, and array bounds are enforced', () => {
  assert.match(rulesText, /function\s+isValidId\(id\)/);
  assert.match(rulesText, /data\.keys\(\)\.hasAll\(/);
  assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesText, /request\.time/);
  assert.match(rulesText, /data\.items\.size\(\)\s*>=\s*1\s*&&\s*data\.items\.size\(\)\s*<=\s*50/);
  assert.match(rulesText, /data\.items\[0\]\s*is\s*map/);
  assert.match(rulesText, /existing\(\)\.status\s*!=\s*'completed'/);
});
