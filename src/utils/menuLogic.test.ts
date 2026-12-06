import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_MENU_ITEMS } from '../data/seedMenu';
import {
  calculateCartTotals,
  countByCategory,
  filterMenuItems,
  formatEgp,
  formatPaymentMethodLabel,
  isPlausibleContactPhone,
  isPlausibleCustomerName,
  isPlausibleDeliveryAddress,
  isSafeIdentifier,
  isSafeImageUrl,
  normalizePhoneNumber,
  reconcileCartWithMenu,
  sanitizePlainText,
  upsertCartItem,
  validateMenuItemInput,
  validateOrderInput,
} from './menuLogic';

test('seed menu contains all 66 Coco Madinaty items with positive prices and images', () => {
  assert.equal(SEED_MENU_ITEMS.length, 66);
  for (const item of SEED_MENU_ITEMS) {
    assert.ok(item.name.length > 0);
    assert.ok(item.price > 0, `Expected positive price for ${item.name}`);
    assert.ok(item.imageUrl.startsWith('/src/assets/images/'));
  }
});

test('formatEgp formats decimals, zero, thousands, and invalid numbers safely', () => {
  assert.equal(formatEgp(370.5), 'EGP 370.50');
  assert.equal(formatEgp(1425), 'EGP 1,425.00');
  assert.equal(formatEgp(39.9), 'EGP 39.90');
  assert.equal(formatEgp(Number.NaN), 'EGP 0.00');
  assert.equal(formatEgp(Number.POSITIVE_INFINITY), 'EGP 0.00');
});

test('filterMenuItems filters by category, English, and Arabic search queries', () => {
  const burgers = filterMenuItems(SEED_MENU_ITEMS, 'Burgers & Rolls', '');
  assert.equal(burgers.length, 7);
  assert.ok(burgers.some((item) => item.name === 'Coco Burger'));

  const teriyaki = filterMenuItems(SEED_MENU_ITEMS, 'All', '  TERIYAKI ');
  assert.equal(teriyaki.length, 1);
  assert.equal(teriyaki[0].name, 'Pineapple Teriyaki Chicken');

  const arabicMatch = filterMenuItems(SEED_MENU_ITEMS, 'All', 'ريد بول');
  assert.ok(arabicMatch.length >= 1);
});

test('countByCategory tallies every category accurately', () => {
  const counts = countByCategory(SEED_MENU_ITEMS);
  assert.equal(counts.All, 66);
  assert.equal(counts['Beef & Steaks'], 6);
  assert.equal(counts['Chicken Mains'], 10);
});

test('upsertCartItem and calculateCartTotals handle additions, bounds, NaN, and removals', () => {
  const cocoBurger = SEED_MENU_ITEMS.find((i) => i.id === 'coco-burger')!;
  const lemon = SEED_MENU_ITEMS.find((i) => i.id === 'lemon-juice')!;

  let cart = upsertCartItem([], cocoBurger, 1);
  cart = upsertCartItem(cart, cocoBurger, 1);
  cart = upsertCartItem(cart, lemon, 1);

  // Ignore NaN / Infinity / 0 deltas safely
  cart = upsertCartItem(cart, cocoBurger, Number.NaN);
  cart = upsertCartItem(cart, cocoBurger, Number.POSITIVE_INFINITY);
  cart = upsertCartItem(cart, cocoBurger, 0);

  const totals = calculateCartTotals(cart);
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.subtotal, 820.8);

  // Clamp upper quantity at 99
  cart = upsertCartItem(cart, lemon, 500);
  assert.equal(cart.find((c) => c.item.id === lemon.id)?.quantity, 99);

  cart = upsertCartItem(cart, cocoBurger, -2);
  assert.equal(cart.length, 1);
});

test('reconcileCartWithMenu recovers safely from corrupt data, merges duplicates, and syncs prices', () => {
  assert.deepEqual(reconcileCartWithMenu(null, SEED_MENU_ITEMS), []);
  assert.deepEqual(reconcileCartWithMenu('corrupt', SEED_MENU_ITEMS), []);

  const cocoBurger = SEED_MENU_ITEMS.find((i) => i.id === 'coco-burger')!;
  const reconciled = reconcileCartWithMenu(
    [
      { item: { id: 'coco-burger', price: 1 }, quantity: 2 },
      { item: { id: 'coco-burger', price: 1 }, quantity: 3 },
      { item: { id: 'deleted-dish' }, quantity: 2 },
      { item: { id: 'lemon-juice' }, quantity: -5 },
      { item: { id: 'lemon-juice' }, quantity: Number.POSITIVE_INFINITY },
    ],
    SEED_MENU_ITEMS
  );

  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0].quantity, 5);
  assert.equal(reconciled[0].item.price, cocoBurger.price);
});

test('isSafeImageUrl blocks XSS payloads and traversal while allowing safe assets and URLs', () => {
  assert.equal(isSafeImageUrl('/src/assets/images/dish_coco_burger_1795014901873.jpg'), true);
  assert.equal(isSafeImageUrl('https://example.com/burger.jpg'), true);
  assert.equal(isSafeImageUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);

  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeImageUrl('/src/assets/../../etc/passwd'), false);
  assert.equal(isSafeImageUrl('https://user:pass@example.com/a.jpg'), false);
});

test('validateMenuItemInput rejects invalid inputs and extreme prices while sanitizing valid items', () => {
  const bad = validateMenuItemInput({
    name: 'A',
    description: 'Fresh',
    price: -5,
    category: 'Desserts',
    imageUrl: '',
  });
  assert.equal(bad.valid, false);

  const hugePrice = validateMenuItemInput({
    name: 'Gold Steak',
    description: 'Expensive steak',
    price: 9999999,
    category: 'Beef & Steaks',
    imageUrl: '/src/assets/images/dish_truffle_steak_1795014902406.jpg',
  });
  assert.equal(hugePrice.valid, false);

  const xssImage = validateMenuItemInput({
    name: 'Test Dish',
    description: 'Fresh dessert',
    price: 100,
    category: 'Desserts',
    imageUrl: 'javascript:alert(1)',
  });
  assert.equal(xssImage.valid, false);

  const good = validateMenuItemInput({
    name: '  Coco Tiramisu  ',
    description: '  Espresso soaked ladyfingers with mascarpone cream.  ',
    price: '245.5',
    category: 'Desserts',
    imageUrl: '/src/assets/images/dish_lava_chocolate_1795014907308.jpg',
    isHighlight: true,
  });
  assert.equal(good.valid, true);
  assert.equal(good.sanitized?.name, 'Coco Tiramisu');
  assert.equal(good.sanitized?.price, 245.5);
});

test('validateOrderInput enforces bag, real names/phones, anti-fake patterns, address for delivery, and direct payment methods', () => {
  assert.equal(
    validateOrderInput({ customerName: 'Karim', customerPhone: '01222204651', itemCount: 0 }).valid,
    false
  );
  assert.equal(
    validateOrderInput({ customerName: 'K', customerPhone: '01222204651', itemCount: 2 }).valid,
    false
  );
  assert.equal(
    validateOrderInput({ customerName: 'Karim', customerPhone: 'abc1234', itemCount: 2 }).valid,
    false
  );
  assert.equal(
    validateOrderInput({ customerName: 'Karim', customerPhone: '12345', itemCount: 2 }).valid,
    false
  );
  assert.equal(
    validateOrderInput({
      orderType: 'delivery',
      paymentMethod: 'pos_card',
      customerName: 'Karim',
      customerPhone: '+20 12 2220 4651',
      customerAddress: '   ',
      itemCount: 2,
    }).valid,
    false
  );
  assert.equal(
    validateOrderInput({
      orderType: 'delivery',
      paymentMethod: 'instapay_direct',
      customerName: 'Karim',
      customerPhone: '01222204651',
      customerAddress: 'Madinaty B6, Group 63, Bldg 12',
      itemCount: 2,
    }).valid,
    true
  );
  assert.equal(
    validateOrderInput({
      orderType: 'takeaway',
      paymentMethod: 'cash',
      customerName: 'Karim',
      customerPhone: '01222204651',
      itemCount: 2,
    }).valid,
    true
  );
  assert.equal(
    validateOrderInput({
      orderType: 'takeaway',
      paymentMethod: 'bitcoin' as never,
      customerName: 'Karim',
      customerPhone: '01222204651',
      itemCount: 2,
    }).valid,
    false
  );

  // Anti-fake-order heuristics
  assert.equal(normalizePhoneNumber('+20 12 2220 4651'), '01222204651');
  assert.equal(normalizePhoneNumber('00201094827361'), '01094827361');

  assert.equal(isPlausibleCustomerName('test'), false);
  assert.equal(isPlausibleCustomerName('تيست'), false);
  assert.equal(isPlausibleCustomerName('aaaa'), false);
  assert.equal(isPlausibleCustomerName('كريم أحمد'), true);

  assert.equal(isPlausibleContactPhone('01111111111').valid, false);
  assert.equal(isPlausibleContactPhone('01000000000').valid, false);
  assert.equal(isPlausibleContactPhone('01012345678').valid, false);
  assert.equal(isPlausibleContactPhone('0109482736').valid, false); // 10-digit Egyptian mobile invalid
  assert.equal(isPlausibleContactPhone('01094827361').valid, true);

  assert.equal(isPlausibleDeliveryAddress('Madinaty'), false);
  assert.equal(isPlausibleDeliveryAddress('B6 Group 63 Bldg 12'), true);

  assert.equal(formatPaymentMethodLabel('pos_card'), 'POS Card Machine on Arrival');
  assert.equal(formatPaymentMethodLabel('instapay_direct'), 'Direct InstaPay to Shop');
  assert.equal(sanitizePlainText('Hello\u0000\nWorld   Test', 50), 'Hello World Test');
  assert.equal(sanitizePlainText('<script>alert(1)</script>Karim', 50), 'script alert(1) /script Karim');

  assert.equal(isSafeIdentifier('coco-burger-1a2b3c'), true);
  assert.equal(isSafeIdentifier("' OR 1=1--"), false);
  assert.equal(isSafeIdentifier('1; DROP TABLE orders;'), false);
  assert.equal(isSafeIdentifier('<script>'), false);
  assert.equal(isSafeIdentifier('../etc/passwd'), false);
});
