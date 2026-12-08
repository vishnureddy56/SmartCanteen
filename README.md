# Smart Canteen Ordering & Billing System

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

The **Smart Canteen Ordering & Billing System** is a responsive, browser-based digital canteen application built using pure frontend web technologies (`HTML5`, `CSS3`, `Bootstrap 5`, and `Vanilla JavaScript ES6+`). It enables students and canteen staff to browse food items, check live stock availability, manage a shopping cart, apply promotional coupons or combo offers, calculate 5% GST automatically, generate printable receipts, track order history, and view live sales analytics.

---

## 2. Problem Statement

Traditional college canteens often rely on manual paper tokens, handwritten bills, and verbal stock checks. This leads to:
- Long queues during peak break hours.
- Calculation errors in discounts and GST.
- Lack of real-time visibility into remaining food stock.
- Difficulty tracking daily sales and top-selling items.

---

## 3. Objectives

- Digitize the canteen menu with real-time stock tracking.
- Provide an intuitive shopping cart with strict stock validation.
- Automate discount (`HCL10` coupon & optional Surprise Combo) and 5% GST billing calculations.
- Generate unique Order IDs and printable receipts.
- Persist menu stock, cart items, and order history across browser refreshes using `LocalStorage`.
- Provide a dynamic Sales Report and Order History dashboard.

---

## 4. Technologies Used

- **HTML5**: Semantic document structure and accessibility attributes.
- **CSS3**: Custom styling, CSS variables, responsive media queries, and `@media print` receipt formatting.
- **Bootstrap 5 (v5.3.3)** & **Bootstrap Icons**: Responsive grid system, cards, tables, modals, and toast notifications.
- **Vanilla JavaScript (ES6+)**: Modular application logic, DOM manipulation, and event handling.
- **LocalStorage API**: Client-side persistence of inventory, cart, and completed orders.
- **Fetch API**: Asynchronous loading of initial menu data from `menu.json` with graceful fallback.

---

## 5. Features

- **Dashboard Overview**: Live KPIs for Total Orders, Total Revenue (including GST), Total Items Sold, and Remaining Stock.
- **Food Menu & Inventory**: Displays Veg Biryani (₹120, stock 10), Masala Dosa (₹60, stock 10), and Tea (₹10, stock 20) with availability badges and out-of-stock protection.
- **Shopping Cart**: Add, increment, decrement, remove, or clear items without page reloads; prevents duplicate entries and enforces stock limits.
- **Coupon System (`HCL10`)**: Applies a 10% discount when the original cart subtotal is ₹300 or more; rejects invalid codes or orders below ₹300.
- **Optional Surprise Combo Offer**: *"Veg Biryani + Tea for just ₹115!"* (saves ₹15) — manually selectable by the user without affecting standard orders.
- **GST & Billing Engine**: Calculates 5% GST on the taxable amount after discounts.
- **Order Placement & Printable Receipt**: Validates stock, deducts inventory, generates a unique Order ID, saves the order, and opens a printable receipt modal.
- **Sales Report**: Dynamically computes total orders, total quantity sold, total revenue (incl. GST), per-item breakdown, and top-selling item by revenue.
- **Order History**: Lists all completed orders with View/Print Receipt support.
- **Reset Demo Data**: Restores initial stock, menu, empty cart, and empty order history after user confirmation.

---

## 6. Folder Structure

```text
Smart-Canteen-System/
├── index.html          # Main HTML5 structure and UI sections
├── style.css           # Custom CSS3 styles, responsive rules, and print layout
├── app.js              # Vanilla ES6+ application logic and DOM manipulation
├── menu.json           # Initial food menu and stock data
├── README.md           # Project documentation
├── assets/
│   └── images/         # Food item images (veg-biryani.jpg, masala-dosa.jpg, tea.jpg)
└── screenshots/        # Application screenshots
```

---

## 7. How to Run the Application

1. Open the `Smart-Canteen-System` folder in **Visual Studio Code**.
2. Install/enable the **Live Server** extension (by Ritwick Dey).
3. Right-click `index.html` and select **Open with Live Server**.
4. The application will open in your default browser (e.g., `http://127.0.0.1:5500/index.html`).

> **Note on `file://` Protocol:** Opening `index.html` directly by double-clicking it (`file://` URL) may block `fetch("menu.json")` due to browser CORS security policies. Always run the project using **VS Code Live Server** (or any local HTTP server) so the Fetch API can load `menu.json`. If `fetch` fails, the app automatically falls back to built-in default menu data.

---

## 8. Explanation of Each Source File

- **`index.html`**: Defines the navigation bar, dashboard KPIs, Surprise Combo banner, food menu grid, shopping cart & billing panel, sales report table, order history table, and printable receipt modal.
- **`style.css`**: Implements the warm canteen color palette, card hover effects, sticky desktop billing panel, mobile-first responsive rules (`375px`, `768px`, `1200px`), and `@media print` rules for clean receipt printing.
- **`app.js`**: Manages application state, `fetchInitialMenu()`, `LocalStorage` helpers, cart/inventory validation, billing & GST math, order placement, receipt rendering, sales analytics, and event listeners.
- **`menu.json`**: Stores the structured JSON array of initial food items (`Veg Biryani`, `Masala Dosa`, `Tea`) with prices, stock counts, descriptions, and image paths.

---

## 9. JavaScript Concepts Used

- `let` and `const` block-scoped declarations
- Primitive & reference data types (strings, numbers, booleans, arrays, objects)
- Named functions and arrow functions (`=>`)
- Conditional statements (`if / else`, ternary operators) and loops (`for...of`)
- Higher-order array methods: `map()`, `filter()`, `reduce()`, `find()`, `forEach()`
- DOM selection (`getElementById`, `closest`) and manipulation (`innerHTML`, `textContent`, `classList`)
- Event listeners and event delegation (`DOMContentLoaded`, `click`, `change`, `keydown`)
- Form & input validation (coupon input, stock limits, empty cart checks)
- Template literals, object/array destructuring, and spread operators (`...`)
- `localStorage` persistence with `JSON.parse()` and `JSON.stringify()`
- Asynchronous `fetch()` with `async / await` and `try / catch` error handling

---

## 10. LocalStorage Explanation

The application persists five keys in browser `LocalStorage`:
- `smart_canteen_menu_v1`: Current menu items and remaining stock counts.
- `smart_canteen_cart_v1`: Active shopping cart items and quantities.
- `smart_canteen_orders_v1`: Completed order records with item snapshots and billing breakdowns.
- `smart_canteen_coupon_v1`: Currently applied coupon code (if any).
- `smart_canteen_combo_v1`: Whether the optional Surprise Combo is selected.

All reads and writes are wrapped in `try / catch` blocks with schema sanitization so corrupted or missing data never crashes the application.

---

## 11. Fetch API Explanation

On first launch (when no menu is saved in `LocalStorage`), `fetchInitialMenu()` calls `fetch("menu.json", { cache: "no-store" })`. It shows a loading spinner while fetching, validates the HTTP response (`response.ok`), parses the JSON, and displays a status badge. If the fetch fails (e.g., offline or `file://`), it displays a dismissible warning alert and loads `DEFAULT_MENU`.

---

## 12. Billing Formulas

1. **Subtotal** = $\sum (\text{Item Price} \times \text{Quantity})$
2. **Combo Discount** = ₹15 (only if Surprise Combo is selected and cart has $\ge 1$ Veg Biryani and $\ge 1$ Tea)
3. **Coupon Discount (`HCL10`)** = $10\%$ of Subtotal (only if `Subtotal >= ₹300`)
4. **Taxable Amount** = $\max(0, \text{Subtotal} - \text{Combo Discount} - \text{Coupon Discount})$
5. **GST (5%)** = $\text{Taxable Amount} \times 0.05$
6. **Grand Total** = $\text{Taxable Amount} + \text{GST}$

---

## 13. Mandatory Sample Test Cases

### Sample Order 1
- **Items:** Veg Biryani (2 × ₹120 = ₹240), Masala Dosa (2 × ₹60 = ₹120), Tea (4 × ₹10 = ₹40)
- **Coupon:** `HCL10`
- **Calculations:**
  - Subtotal: **₹400.00**
  - HCL10 Discount (10%): **₹40.00**
  - Taxable Amount: **₹360.00**
  - GST (5%): **₹18.00**
  - Grand Total: **₹378.00**

### Sample Order 2
- **Items:** Masala Dosa (1 × ₹60 = ₹60), Tea (3 × ₹10 = ₹30)
- **Coupon:** `HCL10` attempted → *"Coupon not applicable. Minimum order amount is ₹300."*
- **Calculations:**
  - Subtotal: **₹90.00**
  - Coupon Discount: **₹0.00**
  - Taxable Amount: **₹90.00**
  - GST (5%): **₹4.50**
  - Grand Total: **₹94.50**

### Expected Post-Order State (After Sample Order 1 + Sample Order 2)
- **Remaining Stock:** Veg Biryani = `8`, Masala Dosa = `7`, Tea = `13`
- **Sales Report:** Total Orders = `2`, Total Quantity Sold = `12`, Total Revenue (incl. GST) = `₹472.50`, Top-Selling Item = `Veg Biryani (₹240.00)`

---

## 14. Known Limitations

- **Client-Side Only:** All data is stored in the browser's `LocalStorage`; clearing browser site data resets records, and data is not synced across different devices or browsers.
- **Single Counter / Local Session:** No backend authentication or payment gateway integration is included (per project scope).
- **Local JSON Fetch:** Running directly via `file://` blocks `fetch("menu.json")` in most browsers; a local HTTP server such as VS Code Live Server is recommended.
