/**
 * Smart Canteen Ordering & Billing System — Phase 2 Full-Stack Client
 * Team: IT SQUAD | Department of CSE
 * Geethanjali College of Engineering and Technology
 *
 * Pure Vanilla JavaScript (ES6+), DOM Manipulation, Fetch API (/api/v1/*).
 */

"use strict";

/* ==========================================================================
   1. CONSTANTS & CONFIGURATION
   ========================================================================== */

const API_BASE = "/api/v1";

const LEGACY_STORAGE_KEYS = {
  MENU: "smart_canteen_menu_v1",
  ORDERS: "smart_canteen_orders_v1",
  COUPON: "smart_canteen_coupon_v1",
  COMBO: "smart_canteen_combo_v1",
  MIGRATED: "smart_canteen_migrated_v2"
};

const DRAFT_STORAGE_KEYS = {
  CART: "smart_canteen_cart_v1",
  COUPON: "smart_canteen_draft_coupon_v2",
  COMBO: "smart_canteen_draft_combo_v2"
};

const BILLING_CONFIG = {
  GST_RATE_PERCENT: 5,
  COUPON_CODE: "HCL10",
  COUPON_DISCOUNT_PERCENT: 10,
  COUPON_MIN_SUBTOTAL_PAISE: 30000, // ₹300.00
  COMBO_FIXED_PRICE_PAISE: 11500, // ₹115.00
  COMBO_ITEMS: {
    BIRYANI_ID: "veg-biryani",
    TEA_ID: "tea"
  }
};

/* ==========================================================================
   2. APPLICATION STATE
   ========================================================================== */

let appState = {
  menu: [],
  cart: [],
  orders: [],
  salesReport: null,
  appliedCoupon: null,
  comboSelected: false,
  menuSource: "loading"
};

let receiptModalInstance = null;
let auditLogsModalInstance = null;

/* ==========================================================================
   3. UTILITY & API HELPERS
   ========================================================================== */

const roundCurrency = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const paiseToRupees = (paise) => roundCurrency(Number(paise || 0) / 100);
const rupeesToPaise = (rupees) => Math.round(Number(rupees || 0) * 100);

const formatINR = (amount) => {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(safeAmount);
};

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

const escapeHTML = (str) =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const generateIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const loadDraftFromStorage = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const saveDraftToStorage = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`LocalStorage draft write warning for "${key}":`, error);
  }
};

/**
 * Unified Fetch API wrapper for /api/v1 endpoints.
 */
const apiRequest = async (endpoint, options = {}) => {
  const { headers = {}, ...rest } = options;
  const response = await fetch(`${API_BASE}${endpoint}`, {
    headers: {
      "Content-Type": "application/json",
      ...headers
    },
    ...rest
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Invalid JSON response (HTTP ${response.status})`);
  }

  if (!response.ok || !payload?.success) {
    const errMsg = payload?.error?.message || `Request failed with HTTP ${response.status}`;
    const err = new Error(errMsg);
    err.code = payload?.error?.code || "API_ERROR";
    err.status = response.status;
    throw err;
  }

  return payload.data;
};

/* ==========================================================================
   4. NOTIFICATIONS & INLINE FEEDBACK
   ========================================================================== */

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
   5. DATA MAPPING, MIGRATION & INITIALIZATION
   ========================================================================== */

const normalizeMenuItem = (doc) => ({
  _id: doc._id,
  id: doc.slug,
  slug: doc.slug,
  name: doc.name,
  category: doc.category || "General",
  description: doc.description || "",
  price: paiseToRupees(doc.pricePaise),
  pricePaise: doc.pricePaise,
  stock: Number(doc.stock) || 0,
  image: doc.image || "assets/images/veg-biryani.jpg",
  isVeg: doc.isVeg !== undefined ? Boolean(doc.isVeg) : true
});

const normalizeOrder = (doc) => ({
  _id: doc._id,
  orderId: doc.orderId,
  timestamp: doc.createdAt || doc.timestamp,
  status: doc.status || "Confirmed",
  items: (doc.items || []).map((item) => ({
    itemId: item.itemId,
    id: item.slug,
    name: item.name,
    price: paiseToRupees(item.pricePaise),
    quantity: item.quantity,
    lineTotal: paiseToRupees(item.lineTotalPaise)
  })),
  billing: {
    subtotal: paiseToRupees(doc.subtotalPaise),
    comboApplied: Boolean(doc.combo?.applied),
    comboQuantity: doc.combo?.comboQuantity || 0,
    comboDiscount: paiseToRupees(doc.combo?.comboDiscountPaise || 0),
    couponApplied: Boolean(doc.coupon?.code),
    couponCode: doc.coupon?.code || null,
    couponDiscount: paiseToRupees(doc.coupon?.couponDiscountPaise || 0),
    taxableAmount: paiseToRupees(doc.taxablePaise),
    gstRate: (doc.gstRatePercent || 5) / 100,
    gstAmount: paiseToRupees(doc.gstPaise),
    grandTotal: paiseToRupees(doc.grandTotalPaise)
  }
});

/**
 * One-time migration: read legacy Phase 1 LocalStorage data (if any), import to MongoDB,
 * and retire legacy keys so MongoDB is the sole source of truth.
 */
const migrateLegacyLocalStorageIfNeeded = async () => {
  if (localStorage.getItem(LEGACY_STORAGE_KEYS.MIGRATED) === "true") {
    return;
  }

  const legacyMenu = loadDraftFromStorage(LEGACY_STORAGE_KEYS.MENU, null);
  const legacyOrders = loadDraftFromStorage(LEGACY_STORAGE_KEYS.ORDERS, null);

  if ((Array.isArray(legacyMenu) && legacyMenu.length > 0) || (Array.isArray(legacyOrders) && legacyOrders.length > 0)) {
    try {
      const summary = await apiRequest("/import", {
        method: "POST",
        body: JSON.stringify({
          menu: Array.isArray(legacyMenu) ? legacyMenu : [],
          orders: Array.isArray(legacyOrders) ? legacyOrders : []
        })
      });
      if (summary.ordersImported > 0 || summary.itemsCreated > 0) {
        showToast(
          "Phase 1 Data Migrated",
          `Imported ${summary.itemsCreated} item(s) and ${summary.ordersImported} order(s) to MongoDB.`,
          "info"
        );
      }
    } catch (error) {
      console.warn("Legacy import warning:", error.message);
      return;
    }
  }

  localStorage.removeItem(LEGACY_STORAGE_KEYS.MENU);
  localStorage.removeItem(LEGACY_STORAGE_KEYS.ORDERS);
  localStorage.removeItem(LEGACY_STORAGE_KEYS.COUPON);
  localStorage.removeItem(LEGACY_STORAGE_KEYS.COMBO);
  localStorage.setItem(LEGACY_STORAGE_KEYS.MIGRATED, "true");
};

/**
 * Ensure cart items reflect live MongoDB prices and available stock.
 */
const reconcileCartWithMenu = () => {
  const reconciled = [];
  for (const entry of appState.cart) {
    const menuItem = getMenuItem(entry.id);
    if (!menuItem || menuItem.stock <= 0) continue;
    const clampedQty = Math.min(entry.quantity, menuItem.stock);
    if (clampedQty > 0) {
      reconciled.push({
        _id: menuItem._id,
        id: menuItem.id,
        name: menuItem.name,
        price: menuItem.price,
        quantity: clampedQty
      });
    }
  }
  appState.cart = reconciled;
  validateCouponAndComboAfterCartChange();
  persistCartState();
};

/**
 * Fetch live menu, orders, and sales report from MongoDB via Express API.
 */
const refreshAllDataFromApi = async () => {
  const loadingEl = document.getElementById("menu-loading");
  const alertEl = document.getElementById("menu-alert-area");
  if (loadingEl) loadingEl.classList.remove("d-none");
  if (alertEl) alertEl.innerHTML = "";

  try {
    let rawItems = await apiRequest("/items");

    // If database is completely empty on first launch, seed from menu.json via /import
    if (Array.isArray(rawItems) && rawItems.length === 0) {
      try {
        const res = await fetch("menu.json", { cache: "no-store" });
        if (res.ok) {
          const seedMenu = await res.json();
          await apiRequest("/import", {
            method: "POST",
            body: JSON.stringify({ menu: seedMenu, orders: [] })
          });
          rawItems = await apiRequest("/items");
        }
      } catch (seedErr) {
        console.warn("Initial auto-seed skipped:", seedErr.message);
      }
    }

    const [rawOrders, salesReport] = await Promise.all([
      apiRequest("/orders"),
      apiRequest("/reports/sales")
    ]);

    appState.menu = rawItems.map(normalizeMenuItem);
    appState.orders = rawOrders.map(normalizeOrder);
    appState.salesReport = salesReport;
    appState.menuSource = "MongoDB Atlas (Live API)";

    reconcileCartWithMenu();
  } catch (error) {
    console.error("API sync error:", error);
    appState.menuSource = "API Unavailable";
    if (alertEl) {
      alertEl.innerHTML = `
        <div class="alert alert-danger py-2 small" role="alert">
          <i class="bi bi-exclamation-octagon me-1"></i>
          Failed to connect to backend API: ${escapeHTML(error.message)}
        </div>
      `;
    }
    showToast("Server Connection Error", error.message, "danger");
  } finally {
    if (loadingEl) loadingEl.classList.add("d-none");
  }

  const sourceBadge = document.getElementById("menu-source-badge");
  if (sourceBadge) {
    const isOk = appState.menuSource.includes("MongoDB");
    sourceBadge.innerHTML = `<i class="bi ${
      isOk ? "bi-database-check text-success" : "bi-exclamation-triangle text-danger"
    } me-1"></i>${escapeHTML(appState.menuSource)}`;
  }

  renderAll();
};

const initializeApp = async () => {
  // Load draft cart from LocalStorage
  const savedCart = loadDraftFromStorage(DRAFT_STORAGE_KEYS.CART, []);
  appState.cart = Array.isArray(savedCart)
    ? savedCart.filter(
        (entry) =>
          entry &&
          typeof entry.id === "string" &&
          Number.isInteger(entry.quantity) &&
          entry.quantity > 0
      )
    : [];

  const savedCoupon = loadDraftFromStorage(DRAFT_STORAGE_KEYS.COUPON, null);
  appState.appliedCoupon = typeof savedCoupon === "string" ? savedCoupon : null;

  const savedCombo = loadDraftFromStorage(DRAFT_STORAGE_KEYS.COMBO, false);
  appState.comboSelected = Boolean(savedCombo);

  const modalEl = document.getElementById("receiptModal");
  if (modalEl) {
    receiptModalInstance = new bootstrap.Modal(modalEl);
  }

  const auditEl = document.getElementById("auditLogsModal");
  if (auditEl) {
    auditLogsModalInstance = new bootstrap.Modal(auditEl);
  }

  await migrateLegacyLocalStorageIfNeeded();
  await refreshAllDataFromApi();
};

/* ==========================================================================
   6. CART & INVENTORY LOGIC
   ========================================================================== */

const getMenuItem = (itemId) =>
  appState.menu.find((item) => item.id === itemId || item._id === itemId);

const getCartItem = (itemId) =>
  appState.cart.find((item) => item.id === itemId || item._id === itemId);

const persistCartState = () => {
  saveDraftToStorage(DRAFT_STORAGE_KEYS.CART, appState.cart);
  saveDraftToStorage(DRAFT_STORAGE_KEYS.COUPON, appState.appliedCoupon);
  saveDraftToStorage(DRAFT_STORAGE_KEYS.COMBO, appState.comboSelected);
};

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
    existingCartItem.quantity += 1;
  } else {
    appState.cart.push({
      _id: menuItem._id,
      id: menuItem.id,
      name: menuItem.name,
      price: menuItem.price,
      quantity: 1
    });
  }

  validateCouponAndComboAfterCartChange();
  persistCartState();
  renderAll();
  showToast("Added to Cart", `${menuItem.name} added to your cart.`, "success");
};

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

const removeFromCart = (itemId) => {
  const target = getCartItem(itemId);
  appState.cart = appState.cart.filter((item) => item.id !== itemId && item._id !== itemId);

  validateCouponAndComboAfterCartChange();
  persistCartState();
  renderAll();

  if (target) {
    showToast("Item Removed", `${target.name} removed from cart.`, "info");
  }
};

const clearCart = () => {
  appState.cart = [];
  appState.appliedCoupon = null;
  appState.comboSelected = false;
  const couponInput = document.getElementById("coupon-input");
  if (couponInput) couponInput.value = "";
  setInlineFeedback("coupon-feedback", "");
  setInlineFeedback("combo-feedback", "");
  persistCartState();
  renderAll();
};

/* ==========================================================================
   7. BILLING, COUPON & AUTOMATIC COMBO PREVIEW (Authoritative on Server)
   ========================================================================== */

const calculateComboAndSubtotalPaise = () => {
  const rawItemsTotalPaise = appState.cart.reduce(
    (sum, item) => sum + rupeesToPaise(item.price) * item.quantity,
    0
  );

  const biryani = getCartItem(BILLING_CONFIG.COMBO_ITEMS.BIRYANI_ID);
  const tea = getCartItem(BILLING_CONFIG.COMBO_ITEMS.TEA_ID);
  const biryaniQty = biryani ? biryani.quantity : 0;
  const teaQty = tea ? tea.quantity : 0;
  const comboQuantity = Math.min(biryaniQty, teaQty);

  let comboDiscountPaise = 0;
  if (comboQuantity > 0 && biryani && tea) {
    const individualPairPaise = rupeesToPaise(biryani.price) + rupeesToPaise(tea.price);
    const savingsPerPair = Math.max(0, individualPairPaise - BILLING_CONFIG.COMBO_FIXED_PRICE_PAISE);
    comboDiscountPaise = comboQuantity * savingsPerPair;
  }

  const subtotalPaise = Math.max(0, rawItemsTotalPaise - comboDiscountPaise);
  return { comboQuantity, comboDiscountPaise, subtotalPaise };
};

const validateCouponAndComboAfterCartChange = () => {
  const { subtotalPaise } = calculateComboAndSubtotalPaise();

  if (appState.appliedCoupon === BILLING_CONFIG.COUPON_CODE) {
    if (subtotalPaise < BILLING_CONFIG.COUPON_MIN_SUBTOTAL_PAISE) {
      appState.appliedCoupon = null;
      const couponInput = document.getElementById("coupon-input");
      if (couponInput) couponInput.value = "";
      setInlineFeedback(
        "coupon-feedback",
        "Coupon not applicable. Minimum subtotal (after combo) is ₹300.",
        "danger"
      );
    }
  }
};

const calculateBill = () => {
  const { comboQuantity, comboDiscountPaise, subtotalPaise } = calculateComboAndSubtotalPaise();
  const comboApplied = comboQuantity > 0;

  const couponApplied =
    appState.appliedCoupon === BILLING_CONFIG.COUPON_CODE &&
    subtotalPaise >= BILLING_CONFIG.COUPON_MIN_SUBTOTAL_PAISE;
  const couponDiscountPaise = couponApplied
    ? Math.round((subtotalPaise * BILLING_CONFIG.COUPON_DISCOUNT_PERCENT) / 100)
    : 0;

  const taxablePaise = Math.max(0, subtotalPaise - couponDiscountPaise);
  const gstPaise = Math.round((taxablePaise * BILLING_CONFIG.GST_RATE_PERCENT) / 100);
  const grandTotalPaise = taxablePaise + gstPaise;

  return {
    subtotal: paiseToRupees(subtotalPaise),
    comboApplied,
    comboQuantity,
    comboDiscount: paiseToRupees(comboDiscountPaise),
    couponApplied,
    couponCode: couponApplied ? BILLING_CONFIG.COUPON_CODE : null,
    couponDiscount: paiseToRupees(couponDiscountPaise),
    taxableAmount: paiseToRupees(taxablePaise),
    gstRate: BILLING_CONFIG.GST_RATE_PERCENT / 100,
    gstAmount: paiseToRupees(gstPaise),
    grandTotal: paiseToRupees(grandTotalPaise)
  };
};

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

  const { subtotalPaise } = calculateComboAndSubtotalPaise();
  if (subtotalPaise < BILLING_CONFIG.COUPON_MIN_SUBTOTAL_PAISE) {
    appState.appliedCoupon = null;
    persistCartState();
    renderBillingSummary();
    setInlineFeedback(
      "coupon-feedback",
      "Coupon not applicable. Minimum subtotal (after combo) is ₹300.",
      "danger"
    );
    showToast("Coupon Not Applicable", "Minimum subtotal (after combo) is ₹300.", "warning");
    return;
  }

  appState.appliedCoupon = BILLING_CONFIG.COUPON_CODE;
  persistCartState();
  renderBillingSummary();
  setInlineFeedback("coupon-feedback", "Coupon HCL10 applied! 10% discount unlocked.", "success");
  showToast("Coupon Applied", "HCL10 (10% off) applied successfully.", "success");
};

const handleRemoveCoupon = () => {
  appState.appliedCoupon = null;
  const inputEl = document.getElementById("coupon-input");
  if (inputEl) inputEl.value = "";
  setInlineFeedback("coupon-feedback", "Coupon removed.", "info");
  persistCartState();
  renderBillingSummary();
};

const handleAddComboPair = () => {
  const biryaniMenu = getMenuItem(BILLING_CONFIG.COMBO_ITEMS.BIRYANI_ID);
  const teaMenu = getMenuItem(BILLING_CONFIG.COMBO_ITEMS.TEA_ID);

  if (!biryaniMenu || !teaMenu || biryaniMenu.stock < 1 || teaMenu.stock < 1) {
    showToast("Combo Unavailable", "Veg Biryani or Tea is out of stock.", "danger");
    return;
  }

  const biryaniInCart = getCartItem(biryaniMenu.id)?.quantity || 0;
  const teaInCart = getCartItem(teaMenu.id)?.quantity || 0;
  if (biryaniInCart + 1 > biryaniMenu.stock || teaInCart + 1 > teaMenu.stock) {
    showToast("Stock Limit Reached", "Not enough stock to add another Veg Biryani + Tea combo pair.", "warning");
    return;
  }

  const addOne = (menuItem) => {
    const existing = getCartItem(menuItem.id);
    if (existing) {
      existing.quantity += 1;
    } else {
      appState.cart.push({
        _id: menuItem._id,
        id: menuItem.id,
        name: menuItem.name,
        price: menuItem.price,
        quantity: 1
      });
    }
  };

  addOne(biryaniMenu);
  addOne(teaMenu);

  validateCouponAndComboAfterCartChange();
  persistCartState();
  renderAll();
  showToast("Combo Pair Added", "Added 1 Veg Biryani + 1 Tea. ₹115 combo applied automatically!", "success");
};

/* ==========================================================================
   8. ORDER PLACEMENT, CANCELLATION & RECEIPT
   ========================================================================== */

const placeOrder = async () => {
  if (!Array.isArray(appState.cart) || appState.cart.length === 0) {
    showToast("Empty Cart", "Please add at least one food item before placing an order.", "danger");
    return;
  }

  const placeBtn = document.getElementById("btn-place-order");
  if (placeBtn) {
    placeBtn.disabled = true;
    placeBtn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Placing Order...`;
  }

  try {
    const createdOrder = await apiRequest("/orders", {
      method: "POST",
      headers: {
        "Idempotency-Key": generateIdempotencyKey()
      },
      body: JSON.stringify({
        items: appState.cart.map((item) => ({
          itemId: item._id || item.id,
          quantity: item.quantity
        })),
        couponCode: appState.appliedCoupon
      })
    });

    appState.cart = [];
    appState.appliedCoupon = null;
    appState.comboSelected = false;
    const couponInput = document.getElementById("coupon-input");
    if (couponInput) couponInput.value = "";
    setInlineFeedback("coupon-feedback", "");
    setInlineFeedback("combo-feedback", "");
    persistCartState();

    await refreshAllDataFromApi();
    showToast("Order Confirmed!", `Order ${createdOrder.orderId} placed successfully.`, "success");
    openReceiptModal(createdOrder.orderId);
  } catch (error) {
    showToast("Order Failed", error.message, "danger");
    await refreshAllDataFromApi();
  } finally {
    if (placeBtn) {
      placeBtn.disabled = false;
      placeBtn.innerHTML = `<i class="bi bi-check2-circle me-2"></i>Place Order &amp; Generate Bill`;
    }
  }
};

const cancelOrder = async (orderId) => {
  const confirmed = window.confirm(
    `Cancel order ${orderId}? Item stock will be restored automatically.`
  );
  if (!confirmed) return;

  try {
    await apiRequest(`/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: "PATCH",
      headers: {
        "Idempotency-Key": generateIdempotencyKey()
      }
    });
    showToast("Order Cancelled", `Order ${orderId} cancelled and stock restored.`, "info");
    await refreshAllDataFromApi();
  } catch (error) {
    showToast("Cancel Failed", error.message, "danger");
  }
};

const openReceiptModal = (orderId) => {
  const order = appState.orders.find((o) => o.orderId === orderId);
  const receiptContainer = document.getElementById("printable-receipt");

  if (!order || !receiptContainer) {
    showToast("Receipt Error", "Could not find the requested order receipt.", "danger");
    return;
  }

  const { billing } = order;
  const isCancelled = order.status === "Cancelled";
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
        <span class="badge ${
          isCancelled
            ? "bg-danger-subtle text-danger border border-danger-subtle"
            : "bg-success-subtle text-success border border-success-subtle"
        } px-3 py-1">
          <i class="bi ${isCancelled ? "bi-x-circle-fill" : "bi-patch-check-fill"} me-1"></i>${escapeHTML(
    order.status
  )}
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

      ${
        billing.comboApplied
          ? `<div class="d-flex justify-content-between small text-success mb-1">
               <span>Automatic Combo (${billing.comboQuantity || 1} &times; ₹115)</span>
               <span class="font-mono">-${formatINR(billing.comboDiscount)}</span>
             </div>`
          : ""
      }
      <div class="d-flex justify-content-between small mb-1">
        <span>Subtotal</span>
        <span class="font-mono">${formatINR(billing.subtotal)}</span>
      </div>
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

const getAnalyticsSnapshot = () => {
  if (appState.salesReport) {
    const r = appState.salesReport;
    return {
      totalOrders: r.totalOrders || 0,
      cancelledOrders: r.cancelledOrders || 0,
      totalQuantitySold: r.totalQuantitySold || 0,
      totalRevenue: paiseToRupees(r.totalRevenuePaise),
      itemBreakdown: (r.itemBreakdown || []).map((item) => ({
        name: item.name,
        price: paiseToRupees(item.pricePaise),
        quantitySold: item.quantitySold
      }))
    };
  }

  return {
    totalOrders: 0,
    cancelledOrders: 0,
    totalQuantitySold: 0,
    totalRevenue: 0,
    itemBreakdown: []
  };
};

/* ==========================================================================
   10. DOM RENDERING FUNCTIONS
   ========================================================================== */

const renderDashboard = () => {
  const analytics = getAnalyticsSnapshot();
  const totalStock = appState.menu.reduce((sum, item) => sum + item.stock, 0);
  const outOfStockCount = appState.menu.filter((item) => item.stock === 0).length;

  const setElText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setElText("kpi-total-orders", analytics.totalOrders);
  setElText("kpi-total-revenue", formatINR(analytics.totalRevenue));
  setElText("kpi-items-sold", analytics.totalQuantitySold);
  setElText("kpi-total-stock", totalStock);
  setElText(
    "kpi-stock-status",
    outOfStockCount > 0 ? `${outOfStockCount} item(s) out of stock` : "All items in stock"
  );
};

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

      return `
        <div class="col-12 col-sm-6">
          <article class="menu-card h-100 d-flex flex-column ${isOut ? "out-of-stock" : ""}">
            <div class="menu-img-wrapper">
              <img src="${escapeHTML(item.image)}" alt="${escapeHTML(item.name)}" loading="lazy" />
              <span class="veg-badge">
                <span class="veg-dot"></span>${item.isVeg ? "Pure Veg" : "Non-Veg"}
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

const renderManageMenuModal = () => {
  const tbody = document.getElementById("manage-menu-tbody");
  if (!tbody) return;

  tbody.innerHTML = appState.menu
    .map(
      (item) => `
      <tr data-item-id="${escapeHTML(item._id)}">
        <td class="fw-semibold">${escapeHTML(item.name)}</td>
        <td>
          <input type="number" class="form-control form-control-sm edit-item-price" value="${item.price}" min="1" step="0.01" />
        </td>
        <td>
          <input type="number" class="form-control form-control-sm edit-item-stock" value="${item.stock}" min="0" step="1" />
        </td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-primary save-item-btn me-1">Save</button>
          <button type="button" class="btn btn-sm btn-outline-danger delete-item-btn">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");
};

const updateComboQuantity = (delta) => {
  if (delta > 0) {
    handleAddComboPair();
    return;
  }
  const biryani = getCartItem(BILLING_CONFIG.COMBO_ITEMS.BIRYANI_ID);
  const tea = getCartItem(BILLING_CONFIG.COMBO_ITEMS.TEA_ID);
  if (!biryani || !tea) return;

  const decItem = (item, amount) => {
    const next = item.quantity - amount;
    if (next <= 0) {
      appState.cart = appState.cart.filter((c) => c.id !== item.id);
    } else {
      item.quantity = next;
    }
  };

  decItem(biryani, 1);
  decItem(tea, 1);
  validateCouponAndComboAfterCartChange();
  persistCartState();
  renderAll();
};

const removeComboPairs = () => {
  const { comboQuantity } = calculateComboAndSubtotalPaise();
  if (comboQuantity <= 0) return;

  const biryani = getCartItem(BILLING_CONFIG.COMBO_ITEMS.BIRYANI_ID);
  const tea = getCartItem(BILLING_CONFIG.COMBO_ITEMS.TEA_ID);

  if (biryani) {
    if (biryani.quantity <= comboQuantity) {
      appState.cart = appState.cart.filter((c) => c.id !== biryani.id);
    } else {
      biryani.quantity -= comboQuantity;
    }
  }
  if (tea) {
    if (tea.quantity <= comboQuantity) {
      appState.cart = appState.cart.filter((c) => c.id !== tea.id);
    } else {
      tea.quantity -= comboQuantity;
    }
  }

  validateCouponAndComboAfterCartChange();
  persistCartState();
  renderAll();
  showToast("Combo Removed", "Smart Combo removed from cart.", "info");
};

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

  const { comboQuantity } = calculateComboAndSubtotalPaise();
  const biryaniMenu = getMenuItem(BILLING_CONFIG.COMBO_ITEMS.BIRYANI_ID);
  const teaMenu = getMenuItem(BILLING_CONFIG.COMBO_ITEMS.TEA_ID);
  const biryaniInCart = getCartItem(BILLING_CONFIG.COMBO_ITEMS.BIRYANI_ID)?.quantity || 0;
  const teaInCart = getCartItem(BILLING_CONFIG.COMBO_ITEMS.TEA_ID)?.quantity || 0;
  const canAddAnotherCombo =
    Boolean(biryaniMenu && teaMenu) &&
    biryaniInCart + 1 <= biryaniMenu.stock &&
    teaInCart + 1 <= teaMenu.stock;

  const comboCardHTML =
    comboQuantity > 0
      ? `
        <div class="cart-item-row border-warning bg-warning-subtle bg-opacity-25">
          <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
            <div>
              <div class="fw-bold small">
                Smart Combo (Veg Biryani + Tea)
                <span class="badge text-bg-warning ms-1">COMBO</span>
              </div>
              <div class="text-muted x-small">${formatINR(paiseToRupees(BILLING_CONFIG.COMBO_FIXED_PRICE_PAISE))} each</div>
            </div>
            <button
              type="button"
              class="btn btn-sm btn-link text-danger p-0 combo-remove-btn"
              title="Remove combo"
              aria-label="Remove Smart Combo"
            >
              <i class="bi bi-trash3"></i>
            </button>
          </div>

          <div class="d-flex justify-content-between align-items-center">
            <div class="qty-control-group">
              <button type="button" class="combo-dec-btn" aria-label="Decrease combo quantity">&minus;</button>
              <span>${comboQuantity}</span>
              <button type="button" class="combo-inc-btn" ${!canAddAnotherCombo ? "disabled" : ""} aria-label="Increase combo quantity">+</button>
            </div>
            <span class="fw-bold font-mono small">${formatINR(
              comboQuantity * paiseToRupees(BILLING_CONFIG.COMBO_FIXED_PRICE_PAISE)
            )}</span>
          </div>
        </div>
      `
      : "";

  const individualCardsHTML = appState.cart
    .map((cartItem) => {
      const isComboPart =
        cartItem.id === BILLING_CONFIG.COMBO_ITEMS.BIRYANI_ID ||
        cartItem.id === BILLING_CONFIG.COMBO_ITEMS.TEA_ID;
      const displayQty = isComboPart ? cartItem.quantity - comboQuantity : cartItem.quantity;

      if (displayQty <= 0) return "";

      const menuItem = getMenuItem(cartItem.id);
      const maxStock = menuItem ? menuItem.stock : cartItem.quantity;
      const lineTotal = roundCurrency(cartItem.price * displayQty);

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
              data-remove-qty="${displayQty}"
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
              <span>${displayQty}</span>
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
    .join("");

  container.innerHTML = `
    <div class="d-flex flex-column gap-2">
      ${comboCardHTML}
      ${individualCardsHTML}
    </div>
  `;
};

const renderBillingSummary = () => {
  const bill = calculateBill();

  const setElText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setElText("bill-combo-qty", bill.comboQuantity);
  setElText("bill-combo-discount", `-${formatINR(bill.comboDiscount)}`);
  setElText("bill-subtotal", formatINR(bill.subtotal));
  setElText("bill-coupon-label", bill.couponCode || "None");
  setElText("bill-coupon-discount", `-${formatINR(bill.couponDiscount)}`);
  setElText("bill-taxable", formatINR(bill.taxableAmount));
  setElText("bill-gst", formatINR(bill.gstAmount));
  setElText("bill-grand-total", formatINR(bill.grandTotal));

  const comboBadge = document.getElementById("bill-combo-badge");
  if (comboBadge) {
    comboBadge.textContent = `${bill.comboQuantity} Combo${bill.comboQuantity === 1 ? "" : "s"}`;
    comboBadge.className = bill.comboApplied ? "badge text-bg-success" : "badge text-bg-warning";
  }

  const removeCouponBtn = document.getElementById("btn-remove-coupon");
  const couponInput = document.getElementById("coupon-input");
  if (bill.couponApplied) {
    if (removeCouponBtn) removeCouponBtn.classList.remove("d-none");
    if (couponInput && !couponInput.value) couponInput.value = bill.couponCode;
  } else {
    if (removeCouponBtn) removeCouponBtn.classList.add("d-none");
  }
};

const renderSalesReport = () => {
  const analytics = getAnalyticsSnapshot();

  const setElText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setElText("report-total-orders", analytics.totalOrders);
  setElText("report-cancelled-orders", analytics.cancelledOrders);
  setElText("report-total-qty", analytics.totalQuantitySold);
  setElText("report-total-revenue", formatINR(analytics.totalRevenue));

  const tbody = document.getElementById("sales-report-tbody");
  if (!tbody) return;

  tbody.innerHTML = analytics.itemBreakdown
    .map(
      (item) => `
      <tr>
        <td class="fw-semibold">${escapeHTML(item.name)}</td>
        <td class="text-end font-mono">${formatINR(item.price)}</td>
        <td class="text-end font-mono fw-semibold">${item.quantitySold}</td>
      </tr>
    `
    )
    .join("");
};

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
      const isCancelled = order.status === "Cancelled";

      return `
        <tr>
          <td class="font-mono fw-semibold small">${escapeHTML(order.orderId)}</td>
          <td class="small text-muted">${escapeHTML(formatDateTime(order.timestamp))}</td>
          <td class="small">${itemsSummary}</td>
          <td class="text-end font-mono fw-bold">${formatINR(order.billing.grandTotal)}</td>
          <td>
            <span class="badge ${
              isCancelled
                ? "bg-danger-subtle text-danger border border-danger-subtle"
                : "bg-success-subtle text-success border border-success-subtle"
            }">
              ${escapeHTML(order.status)}
            </span>
          </td>
          <td class="text-end text-nowrap">
            <button
              type="button"
              class="btn btn-sm btn-outline-primary view-receipt-btn me-1"
              data-order-id="${escapeHTML(order.orderId)}"
            >
              <i class="bi bi-printer me-1"></i>Receipt
            </button>
            ${
              !isCancelled
                ? `<button
                     type="button"
                     class="btn btn-sm btn-outline-danger cancel-order-btn"
                     data-order-id="${escapeHTML(order.orderId)}"
                   >
                     Cancel
                   </button>`
                : ""
            }
          </td>
        </tr>
      `;
    })
    .join("");
};

const renderAll = () => {
  renderDashboard();
  renderMenu();
  renderManageMenuModal();
  renderCart();
  renderBillingSummary();
  renderSalesReport();
  renderOrderHistory();
};

/* ==========================================================================
   11. MENU ADMIN CRUD, AUDIT LOGS & REFRESH
   ========================================================================== */

const handleAddItem = async (event) => {
  event.preventDefault();
  const name = document.getElementById("new-item-name")?.value.trim();
  const category = document.getElementById("new-item-category")?.value.trim() || "General";
  const priceRupees = Number(document.getElementById("new-item-price")?.value);
  const stock = Number(document.getElementById("new-item-stock")?.value);
  const description = document.getElementById("new-item-desc")?.value.trim() || "";

  try {
    await apiRequest("/items", {
      method: "POST",
      body: JSON.stringify({
        name,
        category,
        description,
        pricePaise: rupeesToPaise(priceRupees),
        stock: Math.trunc(stock),
        image: "assets/images/veg-biryani.jpg",
        isVeg: true
      })
    });
    event.target.reset();
    showToast("Item Created", `${name} added to MongoDB menu.`, "success");
    await refreshAllDataFromApi();
  } catch (error) {
    showToast("Create Item Failed", error.message, "danger");
  }
};

const handleUpdateOrDeleteItem = async (event) => {
  const row = event.target.closest("tr[data-item-id]");
  if (!row) return;
  const itemId = row.dataset.itemId;

  if (event.target.closest(".save-item-btn")) {
    const priceVal = Number(row.querySelector(".edit-item-price")?.value);
    const stockVal = Number(row.querySelector(".edit-item-stock")?.value);
    try {
      await apiRequest(`/items/${encodeURIComponent(itemId)}`, {
        method: "PATCH",
        body: JSON.stringify({
          pricePaise: rupeesToPaise(priceVal),
          stock: Math.trunc(stockVal)
        })
      });
      showToast("Item Updated", "Price and stock saved to MongoDB.", "success");
      await refreshAllDataFromApi();
    } catch (error) {
      showToast("Update Failed", error.message, "danger");
    }
  } else if (event.target.closest(".delete-item-btn")) {
    if (!window.confirm("Soft-delete this menu item?")) return;
    try {
      await apiRequest(`/items/${encodeURIComponent(itemId)}`, {
        method: "DELETE"
      });
      showToast("Item Deleted", "Item soft-deleted from active menu.", "info");
      await refreshAllDataFromApi();
    } catch (error) {
      showToast("Delete Failed", error.message, "danger");
    }
  }
};

const loadAndRenderAuditLogs = async (recordId = "") => {
  const tbody = document.getElementById("audit-logs-tbody");
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-3">Loading audit logs...</td></tr>`;
  try {
    const query = recordId ? `?recordId=${encodeURIComponent(recordId)}` : "";
    const logs = await apiRequest(`/auditlogs${query}`);
    if (logs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-3">No audit logs found.</td></tr>`;
      return;
    }

    tbody.innerHTML = logs
      .map(
        (log) => `
        <tr>
          <td class="small text-muted text-nowrap">${escapeHTML(formatDateTime(log.timestamp))}</td>
          <td class="small font-mono">${escapeHTML(log.collectionName)}</td>
          <td><span class="badge text-bg-secondary">${escapeHTML(log.action)}</span></td>
          <td class="small font-mono">${escapeHTML(log.recordId)}</td>
          <td class="x-small font-mono text-muted" style="max-width: 320px; overflow-wrap: anywhere;">
            ${escapeHTML(JSON.stringify(log.newValue ?? log.oldValue ?? {}))}
          </td>
        </tr>
      `
      )
      .join("");
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-3">${escapeHTML(
      error.message
    )}</td></tr>`;
  }
};

const handleRefreshAndClearDraft = async () => {
  clearCart();
  await refreshAllDataFromApi();
  showToast("Refreshed", "Draft cart cleared and live data synced from MongoDB.", "info");
};

/* ==========================================================================
   12. EVENT LISTENERS
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  initializeApp();

  document.getElementById("menu-grid")?.addEventListener("click", (event) => {
    const btn = event.target.closest(".add-to-cart-btn");
    if (!btn) return;
    addToCart(btn.dataset.itemId);
  });

  document.getElementById("cart-items-container")?.addEventListener("click", (event) => {
    if (event.target.closest(".combo-inc-btn")) {
      updateComboQuantity(1);
      return;
    }
    if (event.target.closest(".combo-dec-btn")) {
      updateComboQuantity(-1);
      return;
    }
    if (event.target.closest(".combo-remove-btn")) {
      removeComboPairs();
      return;
    }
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
      const removeQty = Number(removeBtn.dataset.removeQty);
      if (Number.isInteger(removeQty) && removeQty > 0) {
        updateCartQuantity(removeBtn.dataset.itemId, -removeQty);
      } else {
        removeFromCart(removeBtn.dataset.itemId);
      }
    }
  });

  document.getElementById("btn-clear-cart")?.addEventListener("click", () => {
    if (appState.cart.length === 0) return;
    clearCart();
    showToast("Cart Cleared", "All items removed from cart.", "info");
  });

  document.getElementById("btn-apply-coupon")?.addEventListener("click", handleApplyCoupon);
  document.getElementById("btn-remove-coupon")?.addEventListener("click", handleRemoveCoupon);
  document.getElementById("coupon-input")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleApplyCoupon();
    }
  });

  document.getElementById("btn-toggle-combo")?.addEventListener("click", handleAddComboPair);

  document.getElementById("btn-place-order")?.addEventListener("click", placeOrder);

  document.getElementById("order-history-tbody")?.addEventListener("click", (event) => {
    const receiptBtn = event.target.closest(".view-receipt-btn");
    if (receiptBtn) {
      openReceiptModal(receiptBtn.dataset.orderId);
      return;
    }
    const cancelBtn = event.target.closest(".cancel-order-btn");
    if (cancelBtn) {
      cancelOrder(cancelBtn.dataset.orderId);
    }
  });

  document.getElementById("btn-print-receipt")?.addEventListener("click", () => {
    window.print();
  });

  document.getElementById("btn-reset-demo")?.addEventListener("click", handleRefreshAndClearDraft);

  document.getElementById("add-item-form")?.addEventListener("submit", handleAddItem);
  document.getElementById("manage-menu-tbody")?.addEventListener("click", handleUpdateOrDeleteItem);

  document.getElementById("btn-open-audit-logs")?.addEventListener("click", () => {
    if (auditLogsModalInstance) auditLogsModalInstance.show();
    loadAndRenderAuditLogs();
  });

  document.getElementById("btn-filter-audit")?.addEventListener("click", () => {
    const val = document.getElementById("audit-filter-record")?.value.trim() || "";
    loadAndRenderAuditLogs(val);
  });
});
