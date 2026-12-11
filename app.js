/**
 * Smart Canteen Ordering & Billing System
 * Team: IT SQUAD | Department of CSE
 * Geethanjali College of Engineering and Technology
 *
 * Pure Vanilla JavaScript (ES6+), DOM Manipulation, LocalStorage, Fetch API.
 */

"use strict";

/* ==========================================================================
   1. CONSTANTS & DEFAULT DATA
   ========================================================================== */

const STORAGE_KEYS = {
  MENU: "smart_canteen_menu_v1",
  CART: "smart_canteen_cart_v1",
  ORDERS: "smart_canteen_orders_v1",
  COUPON: "smart_canteen_coupon_v1",
  COMBO: "smart_canteen_combo_v1"
};

const BILLING_CONFIG = {
  GST_RATE: 0.05, // 5% GST
  COUPON_CODE: "HCL10",
  COUPON_DISCOUNT_RATE: 0.10, // 10% Discount
  COUPON_MIN_SUBTOTAL: 300,
  COMBO_DISCOUNT_AMOUNT: 15, // Veg Biryani (120) + Tea (10) = 130 -> Combo 115 (Savings 15)
  COMBO_ITEMS: {
    BIRYANI_ID: "veg-biryani",
    TEA_ID: "tea"
  }
};

/**
 * Fallback menu data used if menu.json cannot be fetched (e.g. file:// protocol).
 */
const DEFAULT_MENU = [
  {
    id: "veg-biryani",
    name: "Veg Biryani",
    category: "Main Course",
    description: "Aromatic basmati rice cooked with garden vegetables, saffron, and whole spices, served with cool raita.",
    price: 120,
    stock: 10,
    image: "assets/images/veg-biryani.jpg",
    isVeg: true
  },
  {
    id: "masala-dosa",
    name: "Masala Dosa",
    category: "South Indian",
    description: "Crispy golden fermented crepe stuffed with spiced potato masala, served with coconut chutney and sambar.",
    price: 60,
    stock: 10,
    image: "assets/images/masala-dosa.jpg",
    isVeg: true
  },
  {
    id: "tea",
    name: "Tea",
    category: "Beverages",
    description: "Freshly brewed Indian masala chai infused with cardamom and ginger.",
    price: 10,
    stock: 20,
    image: "assets/images/tea.jpg",
    isVeg: true
  }
];

/* ==========================================================================
   2. APPLICATION STATE
   ========================================================================== */

let appState = {
  menu: [],
  cart: [],
  orders: [],
  appliedCoupon: null,
  comboSelected: false,
  menuSource: "loading"
};

let receiptModalInstance = null;

/* ==========================================================================
   3. UTILITY FUNCTIONS
   ========================================================================== */

/**
 * Round a number accurately to 2 decimal places for currency math.
 * @param {number} value
 * @returns {number}
 */
const roundCurrency = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

/**
 * Format a numeric value in Indian Rupees (₹).
 * @param {number} amount
 * @returns {string}
 */
const formatINR = (amount) => {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(safeAmount);
};

/**
 * Format an ISO timestamp into a readable local date & time string.
 * @param {string} isoString
 * @returns {string}
 */
const formatDateTime = (isoString) => {
  try {
    return new Date(isoString).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short"
    });
  } catch {
    return isoString;
  }
};

/**
 * Escape HTML special characters to prevent XSS in dynamic templates.
 * @param {string} str
 * @returns {string}
 */
const escapeHTML = (str) =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

/**
 * Safely read and parse JSON from LocalStorage.
 * @param {string} key
 * @param {*} fallback
 * @returns {*}
 */
const loadFromStorage = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (error) {
    console.warn(`LocalStorage read error for "${key}":`, error);
    return fallback;
  }
};

/**
 * Safely serialize and write data to LocalStorage.
 * @param {string} key
 * @param {*} value
 * @returns {boolean}
 */
const saveToStorage = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`LocalStorage write error for "${key}":`, error);
    showToast("Storage Error", "Could not save data to browser LocalStorage.", "danger");
    return false;
  }
};

/**
 * Generate a unique human-readable Order ID.
 * @returns {string}
 */
const generateOrderId = () => {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${datePart}-${randomPart}`;
};

/* ==========================================================================
   4. NOTIFICATIONS & INLINE FEEDBACK
   ========================================================================== */

/**
 * Display a Bootstrap toast notification.
 * @param {string} title
 * @param {string} message
 * @param {"success"|"warning"|"danger"|"info"} variant
 */
const showToast = (title, message, variant = "info") => {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const iconMap = {
    success: "bi-check-circle-fill text-success",
    warning: "bi-exclamation-triangle-fill text-warning",
    danger: "bi-x-octagon-fill text-danger",
    info: "bi-info-circle-fill text-primary"
  };

  const toastEl = document.createElement("div");
  toastEl.className = "toast border-0 shadow-lg rounded-3 mb-2";
  toastEl.setAttribute("role", "alert");
  toastEl.setAttribute("aria-live", "assertive");
  toastEl.setAttribute("aria-atomic", "true");

  toastEl.innerHTML = `
    <div class="toast-header bg-white border-bottom-0">
      <i class="bi ${iconMap[variant] || iconMap.info} me-2"></i>
      <strong class="me-auto">${escapeHTML(title)}</strong>
      <small class="text-muted">Just now</small>
      <button type="button" class="btn-close" data-bs-dismiss="toast" aria-label="Close"></button>
    </div>
    <div class="toast-body pt-0 small text-secondary">
      ${escapeHTML(message)}
    </div>
  `;

  container.appendChild(toastEl);
  const toast = new bootstrap.Toast(toastEl, { delay: 3200 });
  toast.show();

  toastEl.addEventListener("hidden.bs.toast", () => {
    toastEl.remove();
  });
};

/**
 * Show an inline alert message inside a target element.
 * @param {string} elementId
 * @param {string} message
 * @param {"success"|"warning"|"danger"|"info"} type
 */
const setInlineFeedback = (elementId, message, type = "danger") => {
  const el = document.getElementById(elementId);
  if (!el) return;

  if (!message) {
    el.classList.add("d-none");
    el.innerHTML = "";
    return;
  }

  const colorMap = {
    success: "text-success",
    warning: "text-warning-emphasis",
    danger: "text-danger",
    info: "text-primary"
  };

  el.className = `small mt-2 fw-medium ${colorMap[type] || "text-danger"}`;
  el.textContent = message;
  el.classList.remove("d-none");
};

/* ==========================================================================
   5. DATA INITIALIZATION & FETCH API
   ========================================================================== */

/**
 * Validate and sanitize menu items array.
 * @param {Array} items
 * @returns {Array}
 */
const sanitizeMenu = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    return DEFAULT_MENU.map((item) => ({ ...item }));
  }

  return items
    .filter((item) => item && typeof item.id === "string" && typeof item.name === "string")
    .map((item) => ({
      ...item,
      price: Number(item.price) > 0 ? Number(item.price) : 0,
      stock: Number.isInteger(Number(item.stock)) && Number(item.stock) >= 0 ? Number(item.stock) : 0
    }));
};

/**
 * Fetch initial menu from local menu.json using Fetch API, with fallback to DEFAULT_MENU.
 * @returns {Promise<{items: Array, source: string}>}
 */
const fetchInitialMenu = async () => {
  const loadingEl = document.getElementById("menu-loading");
  const alertEl = document.getElementById("menu-alert-area");

  if (loadingEl) loadingEl.classList.remove("d-none");
  if (alertEl) alertEl.innerHTML = "";

  try {
    const response = await fetch("menu.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: Failed to fetch menu.json`);
    }
    const data = await response.json();
    const sanitized = sanitizeMenu(data);
    return { items: sanitized, source: "Fetched from menu.json" };
  } catch (error) {
    console.warn("Fetch API fallback triggered:", error.message);
    if (alertEl) {
      alertEl.innerHTML = `
        <div class="alert alert-warning alert-dismissible fade show py-2 small" role="alert">
          <i class="bi bi-exclamation-triangle me-1"></i>
          Could not fetch <code>menu.json</code> (${escapeHTML(error.message)}). Loaded built-in fallback menu.
          <button type="button" class="btn-close py-2" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
      `;
    }
    return {
      items: DEFAULT_MENU.map((item) => ({ ...item })),
      source: "Built-in Fallback Data"
    };
  } finally {
    if (loadingEl) loadingEl.classList.add("d-none");
  }
};

/**
 * Load persisted state from LocalStorage or initialize fresh data.
 */
const initializeApp = async () => {
  const savedMenu = loadFromStorage(STORAGE_KEYS.MENU, null);

  if (Array.isArray(savedMenu) && savedMenu.length > 0) {
    appState.menu = sanitizeMenu(savedMenu);
    appState.menuSource = "Restored from LocalStorage";
  } else {
    const { items, source } = await fetchInitialMenu();
    appState.menu = items;
    appState.menuSource = source;
    saveToStorage(STORAGE_KEYS.MENU, appState.menu);
  }

  // Load persisted cart, orders, coupon, and combo flags safely
  const savedCart = loadFromStorage(STORAGE_KEYS.CART, []);
  appState.cart = Array.isArray(savedCart)
    ? savedCart.filter(
        (entry) =>
          entry &&
          typeof entry.id === "string" &&
          Number.isInteger(entry.quantity) &&
          entry.quantity > 0
      )
    : [];

  const savedOrders = loadFromStorage(STORAGE_KEYS.ORDERS, []);
  appState.orders = Array.isArray(savedOrders) ? savedOrders : [];

  const savedCoupon = loadFromStorage(STORAGE_KEYS.COUPON, null);
  appState.appliedCoupon = typeof savedCoupon === "string" ? savedCoupon : null;

  const savedCombo = loadFromStorage(STORAGE_KEYS.COMBO, false);
  appState.comboSelected = Boolean(savedCombo);

  // Sync UI badge for menu source
  const sourceBadge = document.getElementById("menu-source-badge");
  if (sourceBadge) {
    sourceBadge.innerHTML = `<i class="bi bi-database-check me-1 text-success"></i>${escapeHTML(
      appState.menuSource
    )}`;
  }

  // Initialize Bootstrap Modal instance
  const modalEl = document.getElementById("receiptModal");
  if (modalEl) {
    receiptModalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
  }

  renderAll();
};

/* ==========================================================================
   6. CART & INVENTORY LOGIC
   ========================================================================== */

/**
 * Find a menu item by its ID.
 * @param {string} itemId
 * @returns {object|undefined}
 */
const getMenuItem = (itemId) => appState.menu.find((item) => item.id === itemId);

/**
 * Find a cart entry by item ID.
 * @param {string} itemId
 * @returns {object|undefined}
 */
const getCartItem = (itemId) => appState.cart.find((item) => item.id === itemId);

/**
 * Persist cart, coupon, and combo state to LocalStorage.
 */
const persistCartState = () => {
  saveToStorage(STORAGE_KEYS.CART, appState.cart);
  saveToStorage(STORAGE_KEYS.COUPON, appState.appliedCoupon);
  saveToStorage(STORAGE_KEYS.COMBO, appState.comboSelected);
};

/**
 * Add an item to the cart or increment its quantity if already present.
 * @param {string} itemId
 */
const addToCart = (itemId) => {
  const menuItem = getMenuItem(itemId);
  if (!menuItem) {
    showToast("Item Error", "Selected food item could not be found.", "danger");
    return;
  }

  if (menuItem.stock <= 0) {
    showToast("Out of Stock", `${menuItem.name} is currently out of stock.`, "warning");
    return;
  }

  const existingCartItem = getCartItem(itemId);
  const currentQty = existingCartItem ? existingCartItem.quantity : 0;

  if (currentQty + 1 > menuItem.stock) {
    showToast(
      "Stock Limit Reached",
      `Only ${menuItem.stock} ${menuItem.name}(s) available in stock.`,
      "warning"
    );
    return;
  }

  if (existingCartItem) {
    // Prevent duplicate entries by updating existing quantity
    existingCartItem.quantity += 1;
  } else {
    const { id, name, price } = menuItem;
    appState.cart.push({ id, name, price, quantity: 1 });
  }

  validateCouponAndComboAfterCartChange();
  persistCartState();
  renderAll();
  showToast("Added to Cart", `${menuItem.name} added to your cart.`, "success");
};

/**
 * Update quantity of an existing cart item by delta (+1 or -1).
 * @param {string} itemId
 * @param {number} delta
 */
const updateCartQuantity = (itemId, delta) => {
  const cartItem = getCartItem(itemId);
  const menuItem = getMenuItem(itemId);

  if (!cartItem || !menuItem) return;

  const nextQty = cartItem.quantity + delta;

  if (nextQty <= 0) {
    removeFromCart(itemId);
    return;
  }

  if (nextQty > menuItem.stock) {
    showToast(
      "Stock Limit Exceeded",
      `Cannot order more than ${menuItem.stock} ${menuItem.name}(s).`,
      "warning"
    );
    return;
  }

  cartItem.quantity = nextQty;
  validateCouponAndComboAfterCartChange();
  persistCartState();
  renderAll();
};

/**
 * Remove an item completely from the cart.
 * @param {string} itemId
 */
const removeFromCart = (itemId) => {
  const target = getCartItem(itemId);
  appState.cart = appState.cart.filter((item) => item.id !== itemId);

  validateCouponAndComboAfterCartChange();
  persistCartState();
  renderAll();

  if (target) {
    showToast("Item Removed", `${target.name} removed from cart.`, "info");
  }
};

/**
 * Clear all items from the cart.
 */
const clearCart = () => {
  appState.cart = [];
  appState.appliedCoupon = null;
  appState.comboSelected = false;
  setInlineFeedback("coupon-feedback", "");
  setInlineFeedback("combo-feedback", "");
  persistCartState();
  renderAll();
};

/* ==========================================================================
   7. BILLING, COUPON & COMBO CALCULATIONS
   ========================================================================== */

/**
 * Check whether the cart contains at least 1 Veg Biryani and 1 Tea.
 * @returns {boolean}
 */
const isComboEligible = () => {
  const biryani = getCartItem(BILLING_CONFIG.COMBO_ITEMS.BIRYANI_ID);
  const tea = getCartItem(BILLING_CONFIG.COMBO_ITEMS.TEA_ID);
  return Boolean(biryani && biryani.quantity >= 1 && tea && tea.quantity >= 1);
};

/**
 * Re-validate active coupon and combo when cart quantities change.
 */
const validateCouponAndComboAfterCartChange = () => {
  const subtotal = calculateSubtotal(appState.cart);

  if (appState.appliedCoupon === BILLING_CONFIG.COUPON_CODE) {
    if (subtotal < BILLING_CONFIG.COUPON_MIN_SUBTOTAL) {
      appState.appliedCoupon = null;
      setInlineFeedback(
        "coupon-feedback",
        "Coupon not applicable. Minimum order amount is ₹300.",
        "danger"
      );
    }
  }

  if (appState.comboSelected && !isComboEligible()) {
    appState.comboSelected = false;
    setInlineFeedback(
      "combo-feedback",
      "Surprise Combo unselected because cart needs at least 1 Veg Biryani and 1 Tea.",
      "warning"
    );
  }
};

/**
 * Calculate cart subtotal dynamically.
 * @param {Array} cartItems
 * @returns {number}
 */
const calculateSubtotal = (cartItems) =>
  roundCurrency(
    cartItems.reduce((total, item) => total + Number(item.price) * Number(item.quantity), 0)
  );

/**
 * Calculate complete billing breakdown dynamically.
 * @returns {object}
 */
const calculateBill = () => {
  const subtotal = calculateSubtotal(appState.cart);

  // Combo discount: only applied if explicitly selected AND eligible
  const comboApplied = appState.comboSelected && isComboEligible();
  const comboDiscount = comboApplied ? BILLING_CONFIG.COMBO_DISCOUNT_AMOUNT : 0;

  // Coupon discount: HCL10 gives 10% on original subtotal when subtotal >= ₹300
  const couponApplied =
    appState.appliedCoupon === BILLING_CONFIG.COUPON_CODE &&
    subtotal >= BILLING_CONFIG.COUPON_MIN_SUBTOTAL;
  const couponDiscount = couponApplied
    ? roundCurrency(subtotal * BILLING_CONFIG.COUPON_DISCOUNT_RATE)
    : 0;

  const taxableAmount = roundCurrency(Math.max(0, subtotal - comboDiscount - couponDiscount));
  const gstAmount = roundCurrency(taxableAmount * BILLING_CONFIG.GST_RATE);
  const grandTotal = roundCurrency(taxableAmount + gstAmount);

  return {
    subtotal,
    comboApplied,
    comboDiscount,
    couponApplied,
    couponCode: couponApplied ? BILLING_CONFIG.COUPON_CODE : null,
    couponDiscount,
    taxableAmount,
    gstRate: BILLING_CONFIG.GST_RATE,
    gstAmount,
    grandTotal
  };
};

/**
 * Handle applying a coupon code from the UI input.
 */
const handleApplyCoupon = () => {
  const inputEl = document.getElementById("coupon-input");
  const rawCode = inputEl ? inputEl.value.trim().toUpperCase() : "";

  if (appState.cart.length === 0) {
    setInlineFeedback("coupon-feedback", "Add items to your cart before applying a coupon.", "danger");
    return;
  }

  if (!rawCode) {
    setInlineFeedback("coupon-feedback", "Please enter a coupon code.", "danger");
    return;
  }

  if (appState.appliedCoupon === rawCode) {
    setInlineFeedback("coupon-feedback", `Coupon ${rawCode} is already applied.`, "warning");
    return;
  }

  if (rawCode !== BILLING_CONFIG.COUPON_CODE) {
    setInlineFeedback("coupon-feedback", `Invalid coupon code "${rawCode}".`, "danger");
    showToast("Invalid Coupon", `Coupon "${rawCode}" is not valid.`, "danger");
    return;
  }

  const subtotal = calculateSubtotal(appState.cart);
  if (subtotal < BILLING_CONFIG.COUPON_MIN_SUBTOTAL) {
    appState.appliedCoupon = null;
    persistCartState();
    renderBillingSummary();
    setInlineFeedback(
      "coupon-feedback",
      "Coupon not applicable. Minimum order amount is ₹300.",
      "danger"
    );
    showToast("Coupon Not Applicable", "Coupon not applicable. Minimum order amount is ₹300.", "warning");
    return;
  }

  appState.appliedCoupon = BILLING_CONFIG.COUPON_CODE;
  persistCartState();
  renderBillingSummary();
  setInlineFeedback("coupon-feedback", "Coupon HCL10 applied! 10% discount unlocked.", "success");
  showToast("Coupon Applied", "HCL10 (10% off) applied successfully.", "success");
};

/**
 * Remove the currently applied coupon.
 */
const handleRemoveCoupon = () => {
  appState.appliedCoupon = null;
  const inputEl = document.getElementById("coupon-input");
  if (inputEl) inputEl.value = "";
  setInlineFeedback("coupon-feedback", "Coupon removed.", "info");
  persistCartState();
  renderBillingSummary();
};

/**
 * Toggle the optional Surprise Combo Offer.
 * @param {boolean} fromBanner - If true, auto-adds missing combo items when in stock.
 */
const handleToggleCombo = (fromBanner = false) => {
  if (appState.comboSelected) {
    appState.comboSelected = false;
    setInlineFeedback("combo-feedback", "Surprise Combo removed.", "info");
    persistCartState();
    renderAll();
    return;
  }

  if (fromBanner && !isComboEligible()) {
    const biryaniMenu = getMenuItem(BILLING_CONFIG.COMBO_ITEMS.BIRYANI_ID);
    const teaMenu = getMenuItem(BILLING_CONFIG.COMBO_ITEMS.TEA_ID);

    if (!biryaniMenu || !teaMenu || biryaniMenu.stock < 1 || teaMenu.stock < 1) {
      showToast(
        "Combo Unavailable",
        "Veg Biryani or Tea is out of stock for the Surprise Combo.",
        "danger"
      );
      return;
    }

    if (!getCartItem(biryaniMenu.id)) {
      appState.cart.push({ id: biryaniMenu.id, name: biryaniMenu.name, price: biryaniMenu.price, quantity: 1 });
    }
    if (!getCartItem(teaMenu.id)) {
      appState.cart.push({ id: teaMenu.id, name: teaMenu.name, price: teaMenu.price, quantity: 1 });
    }
  }

  if (!isComboEligible()) {
    appState.comboSelected = false;
    setInlineFeedback(
      "combo-feedback",
      "Add at least 1 Veg Biryani and 1 Tea to apply the Surprise Combo.",
      "danger"
    );
    showToast(
      "Combo Requirements",
      "Cart needs at least 1 Veg Biryani and 1 Tea for Surprise Combo.",
      "warning"
    );
    renderBillingSummary();
    return;
  }

  appState.comboSelected = true;
  setInlineFeedback("combo-feedback", "Surprise Combo applied! You saved ₹15.", "success");
  persistCartState();
  renderAll();
  showToast("Surprise Combo Applied", "Veg Biryani + Tea combo discount (₹15 off) applied!", "success");
};

/* ==========================================================================
   8. ORDER PLACEMENT & RECEIPT GENERATION
   ========================================================================== */

/**
 * Validate cart & stock, place order, update inventory, persist & show receipt.
 */
const placeOrder = () => {
  // 1. Validate non-empty cart
  if (!Array.isArray(appState.cart) || appState.cart.length === 0) {
    showToast("Empty Cart", "Please add at least one food item before placing an order.", "danger");
    return;
  }

  // 2. Validate quantities and stock availability
  for (const cartItem of appState.cart) {
    if (!Number.isInteger(cartItem.quantity) || cartItem.quantity <= 0) {
      showToast("Invalid Quantity", `Invalid quantity for ${cartItem.name}.`, "danger");
      return;
    }
    const menuItem = getMenuItem(cartItem.id);
    if (!menuItem) {
      showToast("Invalid Item", `${cartItem.name} is no longer on the menu.`, "danger");
      return;
    }
    if (cartItem.quantity > menuItem.stock) {
      showToast(
        "Insufficient Stock",
        `Only ${menuItem.stock} ${menuItem.name}(s) remaining in stock.`,
        "danger"
      );
      return;
    }
  }

  // 3. Calculate final bill
  const billing = calculateBill();

  // 4. Create immutable order snapshot
  const newOrder = {
    orderId: generateOrderId(),
    timestamp: new Date().toISOString(),
    status: "Confirmed",
    items: appState.cart.map((item) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      lineTotal: roundCurrency(item.price * item.quantity)
    })),
    billing: { ...billing }
  };

  // 5. Reduce inventory stock
  appState.cart.forEach((cartItem) => {
    const menuItem = getMenuItem(cartItem.id);
    if (menuItem) {
      menuItem.stock -= cartItem.quantity;
    }
  });

  // 6. Save order & updated menu
  appState.orders.unshift(newOrder);
  saveToStorage(STORAGE_KEYS.MENU, appState.menu);
  saveToStorage(STORAGE_KEYS.ORDERS, appState.orders);

  // 7. Clear cart and reset active discounts
  appState.cart = [];
  appState.appliedCoupon = null;
  appState.comboSelected = false;
  const couponInput = document.getElementById("coupon-input");
  if (couponInput) couponInput.value = "";
  setInlineFeedback("coupon-feedback", "");
  setInlineFeedback("combo-feedback", "");
  persistCartState();

  // 8. Update UI & show receipt
  renderAll();
  showToast("Order Confirmed!", `Order ${newOrder.orderId} placed successfully.`, "success");
  openReceiptModal(newOrder.orderId);
};

/**
 * Render a receipt for a given order ID and open the receipt modal.
 * @param {string} orderId
 */
const openReceiptModal = (orderId) => {
  const order = appState.orders.find((o) => o.orderId === orderId);
  const receiptContainer = document.getElementById("printable-receipt");

  if (!order || !receiptContainer) {
    showToast("Receipt Error", "Could not find the requested order receipt.", "danger");
    return;
  }

  const { billing } = order;
  const itemRowsHTML = order.items
    .map(
      (item) => `
      <tr>
        <td>
          <div class="fw-semibold">${escapeHTML(item.name)}</div>
          <div class="text-muted x-small">${formatINR(item.price)} &times; ${item.quantity}</div>
        </td>
        <td class="text-end font-mono fw-semibold">${formatINR(item.lineTotal)}</td>
      </tr>
    `
    )
    .join("");

  receiptContainer.innerHTML = `
    <div class="receipt-box">
      <div class="text-center mb-3">
        <h3 class="h5 fw-extrabold mb-0">GCET SMART CANTEEN</h3>
        <p class="text-muted x-small mb-1">Geethanjali College of Engineering and Technology</p>
        <span class="badge bg-success-subtle text-success border border-success-subtle px-3 py-1">
          <i class="bi bi-patch-check-fill me-1"></i>${escapeHTML(order.status)}
        </span>
      </div>

      <div class="receipt-divider"></div>

      <div class="d-flex justify-content-between small mb-1">
        <span class="text-muted">Order ID:</span>
        <strong class="font-mono">${escapeHTML(order.orderId)}</strong>
      </div>
      <div class="d-flex justify-content-between small">
        <span class="text-muted">Date &amp; Time:</span>
        <span>${escapeHTML(formatDateTime(order.timestamp))}</span>
      </div>

      <div class="receipt-divider"></div>

      <table class="table table-sm table-borderless mb-0">
        <thead class="border-bottom">
          <tr class="x-small text-muted text-uppercase">
            <th>Item</th>
            <th class="text-end">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${itemRowsHTML}
        </tbody>
      </table>

      <div class="receipt-divider"></div>

      <div class="d-flex justify-content-between small mb-1">
        <span>Subtotal</span>
        <span class="font-mono">${formatINR(billing.subtotal)}</span>
      </div>
      ${
        billing.comboApplied
          ? `<div class="d-flex justify-content-between small text-success mb-1">
               <span>Surprise Combo Offer (Veg Biryani + Tea)</span>
               <span class="font-mono">-${formatINR(billing.comboDiscount)}</span>
             </div>`
          : ""
      }
      ${
        billing.couponApplied
          ? `<div class="d-flex justify-content-between small text-success mb-1">
               <span>Coupon Discount (${escapeHTML(billing.couponCode)})</span>
               <span class="font-mono">-${formatINR(billing.couponDiscount)}</span>
             </div>`
          : ""
      }
      <div class="d-flex justify-content-between small mb-1">
        <span>Taxable Amount</span>
        <span class="font-mono">${formatINR(billing.taxableAmount)}</span>
      </div>
      <div class="d-flex justify-content-between small mb-2">
        <span>GST (5%)</span>
        <span class="font-mono">${formatINR(billing.gstAmount)}</span>
      </div>

      <div class="d-flex justify-content-between align-items-center border-top pt-2">
        <strong class="fs-6">Grand Total</strong>
        <strong class="fs-5 text-primary font-mono">${formatINR(billing.grandTotal)}</strong>
      </div>

      <div class="receipt-divider"></div>

      <p class="text-center text-muted x-small mb-0">
        Thank you for dining with us! &bull; Team IT SQUAD
      </p>
    </div>
  `;

  if (receiptModalInstance) {
    receiptModalInstance.show();
  }
};

/* ==========================================================================
   9. SALES REPORT ANALYTICS
   ========================================================================== */

/**
 * Compute dynamic sales analytics from completed orders using array methods.
 * @returns {object}
 */
const computeSalesAnalytics = () => {
  const totalOrders = appState.orders.length;

  // Total revenue collected including GST
  const totalRevenue = roundCurrency(
    appState.orders.reduce((sum, order) => sum + Number(order.billing?.grandTotal || 0), 0)
  );

  // Initialize per-item stats from current menu
  const itemStatsMap = {};
  appState.menu.forEach((menuItem) => {
    itemStatsMap[menuItem.id] = {
      id: menuItem.id,
      name: menuItem.name,
      price: menuItem.price,
      quantitySold: 0,
      revenue: 0
    };
  });

  // Aggregate item quantities & item revenues across all orders
  appState.orders.forEach((order) => {
    (order.items || []).forEach((orderItem) => {
      if (!itemStatsMap[orderItem.id]) {
        itemStatsMap[orderItem.id] = {
          id: orderItem.id,
          name: orderItem.name,
          price: orderItem.price,
          quantitySold: 0,
          revenue: 0
        };
      }
      itemStatsMap[orderItem.id].quantitySold += Number(orderItem.quantity);
      itemStatsMap[orderItem.id].revenue = roundCurrency(
        itemStatsMap[orderItem.id].revenue + Number(orderItem.lineTotal)
      );
    });
  });

  const itemBreakdown = Object.values(itemStatsMap);

  const totalQuantitySold = itemBreakdown.reduce((sum, item) => sum + item.quantitySold, 0);

  // Determine top-selling item by item revenue
  const soldItems = itemBreakdown.filter((item) => item.quantitySold > 0);
  let topSellingItem = "N/A";
  if (soldItems.length > 0) {
    const topItemObj = soldItems.reduce((best, curr) =>
      curr.revenue > best.revenue ? curr : best
    );
    topSellingItem = `${topItemObj.name} (${formatINR(topItemObj.revenue)})`;
  }

  return {
    totalOrders,
    totalQuantitySold,
    totalRevenue,
    topSellingItem,
    itemBreakdown
  };
};

/* ==========================================================================
   10. DOM RENDERING FUNCTIONS
   ========================================================================== */

/**
 * Render Dashboard KPI cards.
 */
const renderDashboard = () => {
  const analytics = computeSalesAnalytics();
  const totalStock = appState.menu.reduce((sum, item) => sum + item.stock, 0);
  const outOfStockCount = appState.menu.filter((item) => item.stock === 0).length;

  document.getElementById("kpi-total-orders").textContent = analytics.totalOrders;
  document.getElementById("kpi-total-revenue").textContent = formatINR(analytics.totalRevenue);
  document.getElementById("kpi-items-sold").textContent = analytics.totalQuantitySold;
  document.getElementById("kpi-total-stock").textContent = totalStock;

  const stockStatusEl = document.getElementById("kpi-stock-status");
  if (stockStatusEl) {
    stockStatusEl.textContent =
      outOfStockCount > 0 ? `${outOfStockCount} item(s) out of stock` : "All items in stock";
  }
};

/**
 * Map a menu item ID or category to a Bootstrap Icon for image-free fallback.
 * @param {object} item
 * @returns {string}
 */
const getFallbackIconClass = (item) => {
  const key = `${item.id || ""} ${item.category || ""}`.toLowerCase();
  if (key.includes("tea") || key.includes("beverage")) return "bi-cup-hot-fill";
  if (key.includes("dosa") || key.includes("south")) return "bi-egg-fried";
  return "bi-fire";
};

/**
 * Render the Food Menu cards.
 */
const renderMenu = () => {
  const gridEl = document.getElementById("menu-grid");
  const countBadge = document.getElementById("menu-count-badge");
  if (!gridEl) return;

  if (countBadge) {
    countBadge.textContent = `${appState.menu.length} Items`;
  }

  gridEl.innerHTML = appState.menu
    .map((item) => {
      const isOut = item.stock <= 0;
      const isLow = item.stock > 0 && item.stock <= 3;

      let statusBadgeClass = "bg-success text-white";
      let statusText = "Available";

      if (isOut) {
        statusBadgeClass = "bg-danger text-white";
        statusText = "Out of Stock";
      } else if (isLow) {
        statusBadgeClass = "bg-warning text-dark";
        statusText = "Low Stock";
      }

      const cartEntry = getCartItem(item.id);
      const inCartQty = cartEntry ? cartEntry.quantity : 0;
      const reachedLimit = inCartQty >= item.stock;

      const fallbackIcon = getFallbackIconClass(item);
      const hasImage = Boolean(item.image);
      const isVeg = item.isVeg !== false;

      return `
        <div class="col-12 col-sm-6">
          <article class="menu-card h-100 d-flex flex-column ${isOut ? "out-of-stock" : ""}">
            <div class="menu-img-wrapper">
              ${
                hasImage
                  ? `<img src="${escapeHTML(item.image)}" alt="${escapeHTML(
                      item.name
                    )}" onerror="this.classList.add('d-none'); this.nextElementSibling.classList.remove('d-none');" />`
                  : ""
              }
              <div class="menu-visual-fallback ${hasImage ? "d-none" : ""}">
                <i class="bi ${fallbackIcon}"></i>
                <span class="fw-bold small">${escapeHTML(item.name)}</span>
                <span class="x-small opacity-75">${escapeHTML(item.category || "Canteen Special")}</span>
              </div>
              <span class="veg-badge ${isVeg ? "" : "non-veg"}">
                <span class="veg-dot"></span>${isVeg ? "Pure Veg" : "Non-Veg"}
              </span>
              <span class="stock-badge ${statusBadgeClass}">
                ${statusText}
              </span>
            </div>

            <div class="p-3 d-flex flex-column flex-grow-1">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
                <h3 class="h5 fw-bold mb-0">${escapeHTML(item.name)}</h3>
                <span class="fw-extrabold text-primary font-mono fs-5">${formatINR(item.price)}</span>
              </div>

              <p class="text-muted x-small mb-3 flex-grow-1">${escapeHTML(item.description || "")}</p>

              <div class="d-flex justify-content-between align-items-center mb-3 small">
                <span class="text-muted">
                  <i class="bi bi-box-seam me-1"></i>Stock:
                  <strong class="${isOut ? "text-danger" : "text-dark"}">${item.stock}</strong>
                </span>
                ${
                  inCartQty > 0
                    ? `<span class="badge text-bg-light border">In Cart: ${inCartQty}</span>`
                    : ""
                }
              </div>

              <button
                type="button"
                class="btn ${isOut ? "btn-secondary" : "btn-primary"} w-100 fw-semibold add-to-cart-btn"
                data-item-id="${escapeHTML(item.id)}"
                ${isOut || reachedLimit ? "disabled" : ""}
              >
                <i class="bi ${isOut ? "bi-slash-circle" : "bi-cart-plus"} me-1"></i>
                ${
                  isOut
                    ? "Out of Stock"
                    : reachedLimit
                    ? "Max Stock in Cart"
                    : "Add to Cart"
                }
              </button>
            </div>
          </article>
        </div>
      `;
    })
    .join("");
};

/**
 * Render Shopping Cart items.
 */
const renderCart = () => {
  const container = document.getElementById("cart-items-container");
  const navBadge = document.getElementById("nav-cart-badge");
  const clearBtn = document.getElementById("btn-clear-cart");

  const totalUnits = appState.cart.reduce((sum, item) => sum + item.quantity, 0);
  if (navBadge) navBadge.textContent = totalUnits;

  if (!container) return;

  if (appState.cart.length === 0) {
    if (clearBtn) clearBtn.classList.add("d-none");
    container.innerHTML = `
      <div class="text-center py-4 px-3 border rounded-3 bg-light">
        <i class="bi bi-cart-x fs-1 text-muted d-block mb-2 opacity-50"></i>
        <p class="fw-semibold mb-1">Your cart is empty</p>
        <p class="text-muted x-small mb-0">Select items from the food menu to start an order.</p>
      </div>
    `;
    return;
  }

  if (clearBtn) clearBtn.classList.remove("d-none");

  container.innerHTML = `
    <div class="d-flex flex-column gap-2">
      ${appState.cart
        .map((cartItem) => {
          const menuItem = getMenuItem(cartItem.id);
          const maxStock = menuItem ? menuItem.stock : cartItem.quantity;
          const lineTotal = roundCurrency(cartItem.price * cartItem.quantity);

          return `
            <div class="cart-item-row">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <div class="fw-bold small">${escapeHTML(cartItem.name)}</div>
                  <div class="text-muted x-small">${formatINR(cartItem.price)} each</div>
                </div>
                <button
                  type="button"
                  class="btn btn-sm btn-link text-danger p-0 remove-cart-btn"
                  data-item-id="${escapeHTML(cartItem.id)}"
                  title="Remove item"
                  aria-label="Remove ${escapeHTML(cartItem.name)}"
                >
                  <i class="bi bi-trash3"></i>
                </button>
              </div>

              <div class="d-flex justify-content-between align-items-center">
                <div class="qty-control-group">
                  <button
                    type="button"
                    class="qty-dec-btn"
                    data-item-id="${escapeHTML(cartItem.id)}"
                    aria-label="Decrease quantity"
                  >
                    &minus;
                  </button>
                  <span>${cartItem.quantity}</span>
                  <button
                    type="button"
                    class="qty-inc-btn"
                    data-item-id="${escapeHTML(cartItem.id)}"
                    ${cartItem.quantity >= maxStock ? "disabled" : ""}
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                <span class="fw-bold font-mono small">${formatINR(lineTotal)}</span>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
};

/**
 * Render Billing Summary, Coupon controls, and Combo toggle state.
 */
const renderBillingSummary = () => {
  const bill = calculateBill();

  document.getElementById("bill-subtotal").textContent = formatINR(bill.subtotal);
  document.getElementById("bill-combo-discount").textContent = `-${formatINR(bill.comboDiscount)}`;
  document.getElementById("bill-coupon-label").textContent = bill.couponCode || "None";
  document.getElementById("bill-coupon-discount").textContent = `-${formatINR(bill.couponDiscount)}`;
  document.getElementById("bill-taxable").textContent = formatINR(bill.taxableAmount);
  document.getElementById("bill-gst").textContent = formatINR(bill.gstAmount);
  document.getElementById("bill-grand-total").textContent = formatINR(bill.grandTotal);

  const removeCouponBtn = document.getElementById("btn-remove-coupon");
  const couponInput = document.getElementById("coupon-input");
  if (bill.couponApplied) {
    if (removeCouponBtn) removeCouponBtn.classList.remove("d-none");
    if (couponInput && !couponInput.value) couponInput.value = bill.couponCode;
  } else {
    if (removeCouponBtn) removeCouponBtn.classList.add("d-none");
  }

  const comboCheckbox = document.getElementById("combo-checkbox");
  const bannerBtn = document.getElementById("btn-toggle-combo");
  if (comboCheckbox) {
    comboCheckbox.checked = bill.comboApplied;
  }
  if (bannerBtn) {
    bannerBtn.innerHTML = bill.comboApplied
      ? `<i class="bi bi-check-circle-fill text-success me-1"></i>Combo Applied (Remove)`
      : `<i class="bi bi-plus-circle me-1"></i>Select Surprise Combo`;
  }
};

/**
 * Render Sales Report section.
 */
const renderSalesReport = () => {
  const analytics = computeSalesAnalytics();

  document.getElementById("report-total-orders").textContent = analytics.totalOrders;
  document.getElementById("report-total-qty").textContent = analytics.totalQuantitySold;
  document.getElementById("report-total-revenue").textContent = formatINR(analytics.totalRevenue);
  document.getElementById("report-top-item").textContent = analytics.topSellingItem;

  const tbody = document.getElementById("sales-report-tbody");
  if (!tbody) return;

  tbody.innerHTML = analytics.itemBreakdown
    .map(
      (item) => `
      <tr>
        <td class="fw-semibold">${escapeHTML(item.name)}</td>
        <td class="text-end font-mono">${formatINR(item.price)}</td>
        <td class="text-end font-mono fw-semibold">${item.quantitySold}</td>
        <td class="text-end font-mono fw-bold text-primary">${formatINR(item.revenue)}</td>
      </tr>
    `
    )
    .join("");
};

/**
 * Render Order History table.
 */
const renderOrderHistory = () => {
  const emptyEl = document.getElementById("order-history-empty");
  const wrapperEl = document.getElementById("order-history-table-wrapper");
  const tbody = document.getElementById("order-history-tbody");
  const countBadge = document.getElementById("history-count-badge");

  if (countBadge) {
    countBadge.textContent = `${appState.orders.length} Order${
      appState.orders.length === 1 ? "" : "s"
    }`;
  }

  if (appState.orders.length === 0) {
    if (emptyEl) emptyEl.classList.remove("d-none");
    if (wrapperEl) wrapperEl.classList.add("d-none");
    return;
  }

  if (emptyEl) emptyEl.classList.add("d-none");
  if (wrapperEl) wrapperEl.classList.remove("d-none");

  tbody.innerHTML = appState.orders
    .map((order) => {
      const itemsSummary = order.items
        .map((item) => `${escapeHTML(item.name)} &times; ${item.quantity}`)
        .join(", ");

      return `
        <tr>
          <td class="font-mono fw-semibold small">${escapeHTML(order.orderId)}</td>
          <td class="small text-muted">${escapeHTML(formatDateTime(order.timestamp))}</td>
          <td class="small">${itemsSummary}</td>
          <td class="text-end font-mono fw-bold">${formatINR(order.billing.grandTotal)}</td>
          <td>
            <span class="badge bg-success-subtle text-success border border-success-subtle">
              ${escapeHTML(order.status)}
            </span>
          </td>
          <td class="text-end">
            <button
              type="button"
              class="btn btn-sm btn-outline-primary view-receipt-btn"
              data-order-id="${escapeHTML(order.orderId)}"
            >
              <i class="bi bi-printer me-1"></i>Receipt
            </button>
          </td>
        </tr>
      `;
    })
    .join("");
};

/**
 * Render all sections of the UI.
 */
const renderAll = () => {
  renderDashboard();
  renderMenu();
  renderCart();
  renderBillingSummary();
  renderSalesReport();
  renderOrderHistory();
};

/* ==========================================================================
   11. RESET DEMO DATA
   ========================================================================== */

const handleResetDemoData = async () => {
  const confirmed = window.confirm(
    "Reset all demo data? This will restore initial menu stock and clear your cart and order history."
  );
  if (!confirmed) return;

  Object.values(STORAGE_KEYS).forEach((key) => {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.warn("Failed to remove storage key:", key, error);
    }
  });

  appState.cart = [];
  appState.orders = [];
  appState.appliedCoupon = null;
  appState.comboSelected = false;

  const couponInput = document.getElementById("coupon-input");
  if (couponInput) couponInput.value = "";
  setInlineFeedback("coupon-feedback", "");
  setInlineFeedback("combo-feedback", "");

  await initializeApp();
  showToast("Demo Reset", "Original menu, stock, cart, and order history restored.", "info");
};

/* ==========================================================================
   12. EVENT LISTENERS
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  initializeApp();

  // Delegated click listener for Menu Add-to-Cart buttons
  document.getElementById("menu-grid")?.addEventListener("click", (event) => {
    const btn = event.target.closest(".add-to-cart-btn");
    if (!btn) return;
    addToCart(btn.dataset.itemId);
  });

  // Delegated click listener for Cart quantity & remove buttons
  document.getElementById("cart-items-container")?.addEventListener("click", (event) => {
    const incBtn = event.target.closest(".qty-inc-btn");
    if (incBtn) {
      updateCartQuantity(incBtn.dataset.itemId, 1);
      return;
    }

    const decBtn = event.target.closest(".qty-dec-btn");
    if (decBtn) {
      updateCartQuantity(decBtn.dataset.itemId, -1);
      return;
    }

    const removeBtn = event.target.closest(".remove-cart-btn");
    if (removeBtn) {
      removeFromCart(removeBtn.dataset.itemId);
    }
  });

  // Clear Cart
  document.getElementById("btn-clear-cart")?.addEventListener("click", () => {
    if (appState.cart.length === 0) return;
    clearCart();
    showToast("Cart Cleared", "All items removed from cart.", "info");
  });

  // Coupon Apply & Remove
  document.getElementById("btn-apply-coupon")?.addEventListener("click", handleApplyCoupon);
  document.getElementById("btn-remove-coupon")?.addEventListener("click", handleRemoveCoupon);
  document.getElementById("coupon-input")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleApplyCoupon();
    }
  });

  // Surprise Combo Controls (Banner button & Billing switch)
  document.getElementById("btn-toggle-combo")?.addEventListener("click", () => {
    handleToggleCombo(true);
  });
  document.getElementById("combo-checkbox")?.addEventListener("change", () => {
    handleToggleCombo(false);
  });

  // Place Order
  document.getElementById("btn-place-order")?.addEventListener("click", placeOrder);

  // Order History Receipt Buttons
  document.getElementById("order-history-tbody")?.addEventListener("click", (event) => {
    const btn = event.target.closest(".view-receipt-btn");
    if (!btn) return;
    openReceiptModal(btn.dataset.orderId);
  });

  // Print Receipt
  document.getElementById("btn-print-receipt")?.addEventListener("click", () => {
    window.print();
  });

  // Reset Demo Data
  document.getElementById("btn-reset-demo")?.addEventListener("click", handleResetDemoData);

  // Update active nav link and collapse mobile menu on navigation
  const navCollapseEl = document.getElementById("mainNavbar");
  const navLinks = document.querySelectorAll("#mainNavbar .nav-link");
  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.forEach((item) => item.classList.remove("active"));
      link.classList.add("active");

      if (navCollapseEl && navCollapseEl.classList.contains("show")) {
        bootstrap.Collapse.getOrCreateInstance(navCollapseEl).hide();
      }
    });
  });
});
