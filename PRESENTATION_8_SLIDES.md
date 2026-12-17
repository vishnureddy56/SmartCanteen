# Smart Canteen Ordering & Billing System — Phase 2 Presentation (8 Slides)

---

## Slide 1: Project Title & Team
- **Title:** Smart Canteen Ordering & Billing System (Phase 2 Full-Stack)
- **Institution:** Geethanjali College of Engineering and Technology (GCET), Department of CSE
- **Team:** **IT SQUAD**
  - N.Vishnu Vardhan Reddy (`23R11A6727`)
  - U.Nithin (`23R11A6744`)
  - K.Reshma (`23R11A66N4`)
  - V.Sahasra (`23R11A6649`)

---

## Slide 2: Problem Statement & Real-World Use
- **Problems Solved:**
  - Peak-hour canteen queues, manual billing & GST calculation mistakes.
  - Client-only `localStorage` limitations: no multi-device sync, no concurrency protection, no audit trail.
- **Real-World Impact:**
  - Prevents inventory overselling during simultaneous student orders.
  - Guarantees accurate billing with integer-paise math, automatic combos, and printable receipts.

---

## Slide 3: Technologies & Concepts Used
- **Frontend:** HTML5, CSS3, Bootstrap 5.3.3, Vanilla ES6+ JavaScript, Fetch API
- **Backend:** Node.js, Express.js, `dotenv`, `cors`, `nodemon`
- **Database:** MongoDB Atlas & Mongoose
- **Key Engineering Concepts:**
  - Integer-paise monetary arithmetic (`100 paise = ₹1.00`)
  - MongoDB multi-document transactions & conditional atomic stock updates
  - Race-free `Idempotency-Key` middleware, soft deletion, partial unique indexes, and audit logging

---

## Slide 4: Workflow & System Architecture
- **MVC-Style Architecture:**
  - `Browser (index.html + app.js)` → `Fetch API (/api/v1/*)` → `Express Routes` → `Idempotency & Error Middleware` → `Controllers` → `Services (Billing, Order, Report, Audit)` → `MongoDB Atlas`
- **One-Time Migration:** Legacy Phase 1 `localStorage` data imported once via `POST /api/v1/import`, then retired.

---

## Slide 5: Important Logic & Database Design
- **5 Collections:** `items`, `orders`, `coupons`, `auditlogs`, `idempotencykeys`
- **Indexes:**
  - `items`: Partial unique index on `name` and `slug` (`isDeleted: false`)
  - `orders`: Compound index `{ status: 1, createdAt: -1 }` (`COLLSCAN` → `IXSCAN`)
  - `idempotencykeys`: Compound unique index `{ key, requestMethod, requestPath }` + 24h TTL
- **Billing Order:** Automatic `₹115` Combo (`min(Biryani, Tea)`) → Resulting Subtotal → `HCL10` (`10%` if `>= ₹300`) → `5%` GST → Grand Total.

---

## Slide 6: UI Screenshots & Verified Backend Responses
- **Responsive UI Screenshots:**
  - Desktop (`1200px`): `screenshots/desktop_1200px.png`
  - Tablet (`768px`): `screenshots/tablet_768px.png`
  - Mobile (`375px`): `screenshots/mobile_375px.png`
- **Actual Sales Report API Response (`GET /api/v1/reports/sales`):**
  ```json
  {
    "success": true,
    "data": {
      "totalOrders": 2,
      "cancelledOrders": 1,
      "totalQuantitySold": 11,
      "totalRevenuePaise": 48300
    }
  }
  ```

---

## Slide 7: Live Demo with Sample Inputs
1. **Order 1 (`2 Biryani + 2 Dosa + 4 Tea + HCL10`):**
   - `2` automatic combos (`₹230`) + `2` Dosa (`₹120`) + `2` Tea (`₹20`) = Subtotal `₹370.00` → Discount `₹37.00` → GST `₹16.65` → **Grand Total `₹349.65`**.
2. **Order 2 (`1 Dosa + 3 Tea`):**
   - `HCL10` rejected (`400 VALIDATION_ERROR`); without coupon = **Grand Total `₹94.50`** → **Cancelled** (`200`), repeat cancel rejected (`409 ALREADY_CANCELLED`).
3. **Price Change & Order 3 (`Tea ₹10 → ₹12`, `1 Biryani + 2 Tea`):**
   - Old orders keep `₹10` snapshot; Order 3 = `1` combo (`₹115`) + `1` Tea (`₹12`) = Subtotal `₹127.00` → **Grand Total `₹133.35`**.
4. **Final Dashboard:** Revenue **`₹483.00`**, Placed: **`2`**, Cancelled: **`1`**, Stock: Biryani `7`, Dosa `8`, Tea `14`.

---

## Slide 8: Challenges, Solutions & Future Work
- **Challenges & Solutions:**
  - *Concurrent overselling* → Solved with MongoDB transactions + atomic `stock >= qty` updates (`7` succeeded, `3` failed `OUT_OF_STOCK` out of 10 parallel requests).
  - *Simultaneous duplicate requests* → Solved with lock-first `Idempotency-Key` middleware.
  - *Floating-point currency drift* → Solved with integer paise arithmetic.
- **Future Work:**
  - Role-based authentication (Student vs. Canteen Admin).
  - UPI / payment gateway integration and live kitchen order queue display.
