# Firestore Security Specification — Coco Restaurants Madinaty

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any path outside explicit rules (`/menuItems`, `/orders`, `/blockedPhones`, `/admins`, `/test/connection`) is unconditionally denied.
2. **PII Isolation**: `/orders` (contains `customerName`, `customerPhone`, `customerAddress`) and `/blockedPhones` (contains `phone`) are readable and listable **only** by verified restaurant admins (`email_verified == true` and bootstrapped admin email `drmona1877@gmail.com`, or listed in `/admins/{uid}` for single-doc operations). Visitors and non-admin signed-in users cannot `get`, `list`, `create`, `update`, or `delete` orders or blocked phones.
3. **Catalog Integrity**: `/menuItems` contains zero PII and is publicly readable, while writes require `isAdmin()`, strict `MenuItem` schema keys/bounds/categories, `isValidId(itemId)`, immutable `id`, and server `updatedAt == request.time`.
4. **Admin Bootstrap & Escalation Prevention**: Only the bootstrapped verified owner (`drmona1877@gmail.com`) can manage `/admins/{adminUid}`, preventing self-assigned privilege escalation.
5. **Temporal & Array Integrity**: All `createdAt`, `updatedAt`, and `blockedAt` timestamps must equal `request.time` on creation/modification, `createdAt` and `orderNumber` are immutable on updates, and `Order.items` is bounded (`1..50`) with first-element map validation.

## 2. The "Dirty Dozen" Payloads (Adversarial TDD Matrix)
1. **Unauthenticated Order Read**: Anonymous user calls `getDoc('/orders/CM-1001')` -> `PERMISSION_DENIED`.
2. **Non-Admin Signed-In Order List Scraping**: Verified non-admin user queries `collection('orders')` -> `PERMISSION_DENIED`.
3. **Spoofed Unverified Email Admin Claim**: User with matching email but `email_verified: false` accesses `/orders` -> `PERMISSION_DENIED`.
4. **Public Blocked-Phone Enumeration**: Non-admin user reads `/blockedPhones/01094827361` -> `PERMISSION_DENIED`.
5. **Self-Assigned Admin Escalation**: Non-admin authenticated user creates `/admins/{theirUid}` with `role: 'owner'` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection on MenuItem**: Admin creates `/menuItems/coco-1` with unexpected extra key `secretDiscount: true` -> `PERMISSION_DENIED`.
7. **ID Poisoning on MenuItem**: Admin writes `/menuItems/bad$id..injection` -> `PERMISSION_DENIED`.
8. **Menu Price Negative / Out-of-Range Poisoning**: Admin sets `price: -50` or `price: 9999999` on `/menuItems/coco-1` -> `PERMISSION_DENIED`.
9. **Client-Spoofed Timestamp on Order**: Admin writes `/orders/CM-1001` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Order Number Mutation**: Admin updates `/orders/CM-1001` attempting to mutate `orderNumber` or `createdAt` -> `PERMISSION_DENIED`.
11. **Unbounded Empty Items Array on Order**: Admin creates `/orders/CM-1001` with `items: []` -> `PERMISSION_DENIED`.
12. **Shadow Field on BlockedPhone**: Admin writes `/blockedPhones/01094827361` with unauthorized key `adminSecret: 'x'` or mismatched `blockedByUid` -> `PERMISSION_DENIED`.
