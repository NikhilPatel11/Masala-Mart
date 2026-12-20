# MasalaMart Firestore Security Specification

## 1. Data Invariants
1. **Strict Identity Ownership**: Every user profile (`/users/{userId}`), order (`/orders/{orderId}`), and review (`/products/{productId}/reviews/{reviewId}`) must bind its owner UID to `request.auth.uid`.
2. **Verified Email Gate**: All mutations require `request.auth.token.email_verified == true`.
3. **Admin Authorization**: Admin rights are granted exclusively to the verified owner email (`neelp890460@gmail.com`) or a UID present in `/admins/{uid}`. Clients can never self-assign admin or delivery staff roles.
4. **PII Isolation**: Customer phone numbers, email addresses, and delivery coordinates in `/users/{userId}` and `/orders/{orderId}` are readable only by the owning customer, assigned delivery staff (orders only), or verified admins.
5. **Relational Sync & Existence**: Every review must verify its parent `/products/{productId}` exists before creation.
6. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps on creates and updates are verified against server `request.time`.
7. **State Machine & Terminal Locking**: Orders start in `placed` with `deliveryStaffId == ''` and cannot be forged as `PAID` by clients. Once an order reaches `delivered` or `cancelled`, non-admins cannot modify it.
8. **Bounded Arrays & Strict Keys**: Every document enforces `keys().hasAll(...) && keys().hasOnly(...)` on creation and strict `affectedKeys().hasOnly(...)` action allowlists on updates, with string `.size()` and array `.size()` limits.

## 2. Adversarial Test Scenarios ("Dirty Dozen")
1. **Shadow Field Injection on Profile**: User creates `/users/{uid}` with extra `isAdmin: true`. -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: Caller has admin email with `email_verified: false`. -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: Customer A calls `get` on `/users/{customerB}`. -> `PERMISSION_DENIED`.
4. **Blanket Orders List Scrape**: Customer A queries `/orders` without `where('userId', '==', uid)`. -> `PERMISSION_DENIED`.
5. **Order Status Forgery on Create**: Customer creates `/orders/{id}` with `status: 'delivered'`. -> `PERMISSION_DENIED`.
6. **Payment Status Forgery on Create**: Customer creates `/orders/{id}` with `paymentStatus: 'PAID'`. -> `PERMISSION_DENIED`.
7. **ID Poisoning Attack**: Attacker writes document with 200-char or invalid-char ID. -> `PERMISSION_DENIED`.
8. **Orphaned Review Creation**: Customer creates review under non-existent `/products/fake-id/reviews/r1`. -> `PERMISSION_DENIED`.
9. **Unauthorized Product Write**: Customer updates `/products/turmeric` price to `1`. -> `PERMISSION_DENIED`.
10. **Terminal State Reopen**: Delivery staff updates a `delivered` order back to `out_for_delivery`. -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Delivery staff updates `status` to a 1MB string or `12345`. -> `PERMISSION_DENIED`.
12. **Client-Forged Timestamp**: Customer creates an order with `createdAt` set to a past year. -> `PERMISSION_DENIED`.
