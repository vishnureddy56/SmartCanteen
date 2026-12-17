# Smart Canteen Ordering & Billing System — Phase 2 (Full-Stack)

**Team:** IT SQUAD  
**Department:** Computer Science and Engineering  
**College:** Geethanjali College of Engineering and Technology  

**Team Members:**
1. N.Vishnu Vardhan Reddy — `23R11A6727`
2. U.Nithin — `23R11A6744`
3. K.Reshma — `23R11A66N4`
4. V.Sahasra — `23R11A6649`

---

## 1. Project Overview

The **Smart Canteen Ordering & Billing System (Phase 2)** extends the Phase 1 Bootstrap 5 + Vanilla JS frontend into a production-style full-stack web application powered by **Node.js**, **Express.js**, **MongoDB Atlas**, and **Mongoose**. MongoDB Atlas is the sole authoritative source of truth for menu items, inventory stock, orders, coupons, audit logs, and idempotency keys, while preserving the responsive Phase 1 UI and printable receipts.

---

## 2. Problem Statement

Manual canteen counters and browser-only `localStorage` apps suffer from:
- Inventory overselling during concurrent break-hour orders.
- Floating-point rounding errors in discounts and GST.
- Lack of multi-device persistence, audit trails, and safe order cancellation.
- Duplicate order creation on double-clicks or network retries.

---

## 3. Technology Stack

- **Frontend:** HTML5, CSS3, Bootstrap 5.3.3, Bootstrap Icons 1.11.3, Vanilla ES6+ JavaScript, Fetch API
- **Backend:** Node.js (ES Modules), Express.js (`4.21.2`), `cors`, `dotenv`, `nodemon` (dev)
- **Database:** MongoDB Atlas + Mongoose (`8.9.5`) with multi-document transactions

---

## 4. Key Features

- **Authoritative Integer-Paise Billing Engine:** All monetary values stored and computed in integer paise (`100 paise = ₹1.00`).
- **Automatic Combo Offer (`₹115` Fixed):** Automatically pairs `1 Veg Biryani + 1 Tea` as many times as possible (`min(biryaniQty, teaQty)`), keeping the combo price fixed at `₹115` even when Tea's individual price changes.
- **Coupon Engine (`HCL10`):** Applies `10%` discount when post-combo subtotal is `>= ₹300` (`30000` paise); rejects ineligible coupons with `400 VALIDATION_ERROR`.
- **5% GST Calculation:** Computed on taxable amount after combo and coupon discounts.
- **Atomic Stock & Concurrency Protection:** Uses MongoDB transactions (`session.withTransaction`) and conditional `stock: { $gte: quantity }` updates so stock never goes negative.
- **Race-Free Idempotency (`Idempotency-Key`):** Prevents duplicate orders or double stock deductions on retries and simultaneous requests.
- **Atomic Order Cancellation:** Restores item stock, marks order `Cancelled`, rejects repeated cancellations with `409 ALREADY_CANCELLED`, and excludes cancelled orders from revenue and quantities sold.
- **Soft Deletion & Audit Trail:** `isDeleted: true` preserves historical integrity while `auditlogs` records every `CREATE`, `UPDATE`, `DELETE`, `STOCK_DEDUCT`, `STOCK_RESTORE`, `CANCEL`, and `IMPORT`.
- **One-Time Phase 1 Migration (`POST /api/v1/import`):** Imports legacy `localStorage` data idempotently.

---

## 5. Architecture

Clean MVC-style backend architecture:
- **Routes (`server/routes/`)** → **Middleware (`server/middleware/`)** → **Controllers (`server/controllers/`)** → **Services (`server/services/`)** → **Models (`server/models/`)**
- Frontend ([app.js](file:///c:/Users/vishn/OneDrive/Smart-Canteen-System/app.js)) communicates exclusively with `/api/v1/*` endpoints via `fetch()`.

---

## 6. Folder Structure

```text
Smart-Canteen-System/
├── index.html                                # Phase 1 UI + Phase 2 Manage Menu & Audit modals
├── style.css                                 # Custom CSS3, responsive & @media print styles
├── app.js                                    # Vanilla ES6+ client connected to /api/v1/*
├── menu.json                                 # Initial menu seed reference
├── server.js                                 # Express app entry point & graceful shutdown
├── package.json                              # Dependencies & npm scripts (start, dev, seed)
├── .env.example                              # Environment variable template
├── .gitignore                                # Ignores node_modules/ and .env
├── Smart-Canteen-Phase2.postman_collection.json
├── PRESENTATION_8_SLIDES.md
├── assets/images/                            # Food item images
├── screenshots/                              # Responsive UI screenshots
└── server/
    ├── config/
    │   ├── constants.js                      # Billing & status constants
    │   └── db.js                             # MongoDB Atlas connection & listeners
    ├── controllers/                          # Request/response handlers
    ├── middleware/                           # idempotency, requestLogger, notFound, errorHandler
    ├── models/                               # Item, Order, Coupon, AuditLog, IdempotencyKey
    ├── routes/                               # /api/v1/* route definitions
    ├── scripts/
    │   └── seed.js                           # Database reset & initial seed script
    ├── services/                             # Business logic, transactions, aggregation
    └── utils/                                # AppError, asyncHandler, currency, orderIdGenerator
```

---

## 7. Installation & Setup

1. **Install dependencies:**
   ```powershell
   npm install
   ```
2. **Configure environment (`.env`):**
   Copy `.env.example` to `.env` and set your MongoDB Atlas URI:
   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/smart_canteen?retryWrites=true&w=majority
   ```
3. **MongoDB Atlas Setup:**
   - Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
   - Add a database user under **Database Access**.
   - Allow your IP address under **Network Access**.
   - Copy the **Drivers → Node.js** connection string into `MONGODB_URI`.

---

## 8. Running the Application & Seed Script

- **Reset & seed initial sample data** (`Veg Biryani ₹120 / 10`, `Masala Dosa ₹60 / 10`, `Tea ₹10 / 20`, `HCL10`):
  ```powershell
  npm run seed
  ```
- **Start in development mode (with `nodemon`):**
  ```powershell
  npm run dev
  ```
- **Start in production mode:**
  ```powershell
  npm start
  ```
- Open **`http://localhost:5000`** in your browser (Express serves both the frontend and `/api/v1/*` APIs).

---

## 9. API Endpoint Documentation (`/api/v1`)

All responses follow:
- **Success:** `{ "success": true, "data": ... }`
- **Error:** `{ "success": false, "error": { "code": "...", "message": "..." } }`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Server health check |
| `GET` | `/api/v1/items` | List active menu items |
| `GET` | `/api/v1/items/:id` | Get item by `_id` or `slug` |
| `POST` | `/api/v1/items` | Create menu item (supports `Idempotency-Key`) |
| `PATCH` | `/api/v1/items/:id` | Update item price, stock, or details |
| `DELETE` | `/api/v1/items/:id` | Soft-delete item (`isDeleted: true`) |
| `GET` | `/api/v1/orders` | List non-deleted orders |
| `POST` | `/api/v1/orders` | Place order atomically (supports `Idempotency-Key`) |
| `PATCH` | `/api/v1/orders/:id/cancel` | Cancel Confirmed order & restore stock |
| `GET` | `/api/v1/reports/sales` | MongoDB aggregation sales report |
| `POST` | `/api/v1/import` | One-time Phase 1 `localStorage` migration |
| `GET` | `/api/v1/auditlogs?recordId=` | Query audit trail |

### Sample Request & Response (`POST /api/v1/orders`)
**Request:**
```json
{
  "items": [
    { "itemId": "veg-biryani", "quantity": 2 },
    { "itemId": "masala-dosa", "quantity": 2 },
    { "itemId": "tea", "quantity": 4 }
  ],
  "couponCode": "HCL10"
}
```
**Response (`201 Created`):**
```json
{
  "success": true,
  "data": {
    "orderId": "ORD-20261217-688447",
    "combo": { "applied": true, "comboQuantity": 2, "comboDiscountPaise": 3000, "comboPricePaise": 11500 },
    "coupon": { "code": "HCL10", "discountPercent": 10, "couponDiscountPaise": 3700 },
    "subtotalPaise": 37000,
    "discountPaise": 3700,
    "taxablePaise": 33300,
    "gstRatePercent": 5,
    "gstPaise": 1665,
    "grandTotalPaise": 34965,
    "status": "Confirmed"
  }
}
```

---

## 10. Testing Instructions

1. Run `npm run seed` to reset the database to clean initial state.
2. Start the server (`npm start`) and import `Smart-Canteen-Phase2.postman_collection.json` into Postman to test all endpoints.
3. Verify `GET /api/v1/health`, Item CRUD (`201`, `409 DUPLICATE`, `400 VALIDATION_ERROR`, `404 NOT_FOUND`), Order 1 (`₹349.65`), Order 2 (`HCL10` rejected `400`; without coupon `₹94.50`), Tea price update (`₹12`) + Order 3 (`₹133.35`), Order 2 cancel (`200`, repeat `409 ALREADY_CANCELLED`), and `GET /api/v1/reports/sales` (`₹483.00`).
