export const BILLING_CONSTANTS = Object.freeze({
  GST_RATE_PERCENT: 5,
  COMBO_FIXED_PRICE_PAISE: 11500, // ₹115.00 fixed combo price (1 Veg Biryani + 1 Tea)
  COMBO_DISCOUNT_PAISE: 1500, // Default savings when Biryani=₹120 & Tea=₹10
  COMBO_ITEM_SLUGS: Object.freeze({
    BIRYANI: "veg-biryani",
    TEA: "tea"
  }),
  DEFAULT_COUPON: Object.freeze({
    CODE: "HCL10",
    DISCOUNT_PERCENT: 10,
    MIN_SUBTOTAL_PAISE: 30000 // ₹300.00
  })
});

export const ORDER_STATUS = Object.freeze({
  CONFIRMED: "Confirmed",
  CANCELLED: "Cancelled"
});

export const IDEMPOTENCY_TTL_SECONDS = 86400; // 24 hours
