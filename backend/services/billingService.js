import { BILLING_CONSTANTS } from "../config/constants.js";
import { AppError } from "../utils/AppError.js";

/**
 * Compute authoritative integer-paise billing breakdown following Phase 2 rules:
 * 1. Automatic combo (1 Veg Biryani + 1 Tea = ₹115 fixed, applied as many times as possible).
 * 2. Resulting subtotal after combo savings.
 * 3. Apply HCL10 (10%) only if resulting subtotal >= ₹300 (30000 paise); otherwise reject with 400 VALIDATION_ERROR.
 * 4. Calculate 5% GST after discounts (integer half-up rounding).
 * 5. Calculate grand total.
 *
 * @param {object} params
 * @param {Array<{slug: string, quantity: number, pricePaise: number, lineTotalPaise: number}>} params.itemSnapshots
 * @param {object|null} [params.coupon=null]
 */
export const calculateOrderBill = ({ itemSnapshots, coupon = null }) => {
  const rawItemsTotalPaise = itemSnapshots.reduce((sum, item) => sum + item.lineTotalPaise, 0);

  // 1. Automatic combo: min(biryaniQty, teaQty) pairs at fixed ₹115 (11500 paise)
  const biryaniItem = itemSnapshots.find((i) => i.slug === BILLING_CONSTANTS.COMBO_ITEM_SLUGS.BIRYANI);
  const teaItem = itemSnapshots.find((i) => i.slug === BILLING_CONSTANTS.COMBO_ITEM_SLUGS.TEA);
  const biryaniQty = biryaniItem ? biryaniItem.quantity : 0;
  const teaQty = teaItem ? teaItem.quantity : 0;
  const comboQuantity = Math.min(biryaniQty, teaQty);

  let comboDiscountPaise = 0;
  let savingsPerComboPaise = 0;

  if (comboQuantity > 0 && biryaniItem && teaItem) {
    const individualPairPaise = biryaniItem.pricePaise + teaItem.pricePaise;
    savingsPerComboPaise = Math.max(0, individualPairPaise - BILLING_CONSTANTS.COMBO_FIXED_PRICE_PAISE);
    comboDiscountPaise = comboQuantity * savingsPerComboPaise;
  }

  // 2. Resulting subtotal after automatic combo savings
  const subtotalPaise = Math.max(0, rawItemsTotalPaise - comboDiscountPaise);

  // 3 & 4. Coupon validation & 10% discount on resulting subtotal
  let couponDiscountPaise = 0;
  const couponData = {
    couponId: null,
    code: null,
    discountPercent: 0,
    minSubtotalPaise: 0,
    couponDiscountPaise: 0
  };

  if (coupon) {
    if (subtotalPaise < coupon.minSubtotalPaise) {
      const minRupees = Math.round(coupon.minSubtotalPaise / 100);
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        `Coupon ${coupon.code} not applicable. Minimum subtotal is ₹${minRupees}.`
      );
    }

    couponDiscountPaise = Math.round((subtotalPaise * coupon.discountPercent) / 100);
    couponData.couponId = coupon._id;
    couponData.code = coupon.code;
    couponData.discountPercent = coupon.discountPercent;
    couponData.minSubtotalPaise = coupon.minSubtotalPaise;
    couponData.couponDiscountPaise = couponDiscountPaise;
  }

  const discountPaise = couponDiscountPaise;
  const taxablePaise = Math.max(0, subtotalPaise - discountPaise);

  // 5 & 6. 5% GST after discounts + Grand Total
  const gstPaise = Math.round((taxablePaise * BILLING_CONSTANTS.GST_RATE_PERCENT) / 100);
  const grandTotalPaise = taxablePaise + gstPaise;

  return {
    combo: {
      applied: comboQuantity > 0,
      comboQuantity,
      discountPerComboPaise: savingsPerComboPaise,
      comboDiscountPaise,
      comboPricePaise: BILLING_CONSTANTS.COMBO_FIXED_PRICE_PAISE
    },
    coupon: couponData,
    subtotalPaise,
    discountPaise,
    taxablePaise,
    gstRatePercent: BILLING_CONSTANTS.GST_RATE_PERCENT,
    gstPaise,
    grandTotalPaise
  };
};
