import mongoose from "mongoose";
import { Item } from "../models/Item.js";
import { Order } from "../models/Order.js";
import { Coupon } from "../models/Coupon.js";
import { BILLING_CONSTANTS, ORDER_STATUS } from "../config/constants.js";
import { AppError } from "../utils/AppError.js";
import { rupeesToPaise } from "../utils/currency.js";
import { recordAuditLog } from "./auditService.js";

/**
 * One-time idempotent migration from Phase 1 LocalStorage/JSON into MongoDB.
 */
export const importPhase1Data = async (payload) => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError(400, "VALIDATION_ERROR", "Import payload must be a JSON object.");
  }
  const { menu = [], orders = [] } = payload;
  if (!Array.isArray(menu) || !Array.isArray(orders)) {
    throw new AppError(400, "VALIDATION_ERROR", "Import payload 'menu' and 'orders' must be arrays.");
  }
  const session = await mongoose.startSession();
  const summary = {
    itemsCreated: 0,
    itemsSkipped: 0,
    ordersImported: 0,
    ordersSkipped: 0,
    couponsEnsured: 0
  };

  try {
    await session.withTransaction(async () => {
      // 1. Ensure default HCL10 coupon exists
      const couponResult = await Coupon.updateOne(
        { code: BILLING_CONSTANTS.DEFAULT_COUPON.CODE, isDeleted: false },
        {
          $setOnInsert: {
            code: BILLING_CONSTANTS.DEFAULT_COUPON.CODE,
            discountPercent: BILLING_CONSTANTS.DEFAULT_COUPON.DISCOUNT_PERCENT,
            minSubtotalPaise: BILLING_CONSTANTS.DEFAULT_COUPON.MIN_SUBTOTAL_PAISE,
            isActive: true,
            isDeleted: false
          }
        },
        { upsert: true, session }
      );
      if (couponResult.upsertedCount > 0) summary.couponsEnsured += 1;

      // 2. Import menu items (only insert if slug doesn't exist)
      const slugToItemMap = new Map();
      const nameToItemMap = new Map();
      const existingItems = await Item.find({ isDeleted: false }).session(session);
      for (const item of existingItems) {
        slugToItemMap.set(item.slug, item);
        nameToItemMap.set(item.name.toLowerCase(), item);
      }

      if (Array.isArray(menu)) {
        for (const raw of menu) {
          if (!raw || !raw.id || !raw.name) continue;
          const slug = String(raw.id).toLowerCase().trim();
          const lowerName = String(raw.name).trim().toLowerCase();
          if (slugToItemMap.has(slug) || nameToItemMap.has(lowerName)) {
            summary.itemsSkipped += 1;
            continue;
          }

          const pricePaise =
            Number.isInteger(raw.pricePaise) ? raw.pricePaise : rupeesToPaise(raw.price);
          const stock = Number.isInteger(Number(raw.stock)) ? Math.max(0, Number(raw.stock)) : 0;

          const [created] = await Item.create(
            [
              {
                slug,
                name: String(raw.name).trim(),
                category: raw.category || "General",
                description: raw.description || "",
                pricePaise: Math.max(1, pricePaise),
                stock,
                image: raw.image || "",
                isVeg: raw.isVeg !== undefined ? Boolean(raw.isVeg) : true
              }
            ],
            { session }
          );
          slugToItemMap.set(slug, created);
          summary.itemsCreated += 1;
        }
      }

      // 3. Import legacy orders idempotently by orderId
      if (Array.isArray(orders)) {
        for (const rawOrder of orders) {
          if (!rawOrder || !rawOrder.orderId || !Array.isArray(rawOrder.items) || rawOrder.items.length === 0) {
            continue;
          }

          const alreadyExists = await Order.findOne({ orderId: rawOrder.orderId })
            .session(session)
            .lean();
          if (alreadyExists) {
            summary.ordersSkipped += 1;
            continue;
          }

          const billing = rawOrder.billing || {};
          const itemSnapshots = rawOrder.items.map((item) => {
            const slug = String(item.id || item.slug || "").toLowerCase().trim();
            const linkedItem = slugToItemMap.get(slug);
            const pricePaise = rupeesToPaise(item.price);
            const qty = Math.max(1, Number(item.quantity) || 1);
            return {
              itemId: linkedItem ? linkedItem._id : null,
              slug: slug || "legacy-item",
              name: String(item.name || "Legacy Item"),
              quantity: qty,
              pricePaise,
              lineTotalPaise: rupeesToPaise(item.lineTotal ?? item.price * qty)
            };
          });

          const comboDiscountPaise = rupeesToPaise(billing.comboDiscount || 0);
          const couponDiscountPaise = rupeesToPaise(billing.couponDiscount || 0);
          const subtotalPaise = rupeesToPaise(billing.subtotal || 0);
          const discountPaise = comboDiscountPaise + couponDiscountPaise;
          const taxablePaise = rupeesToPaise(billing.taxableAmount || Math.max(0, (subtotalPaise - discountPaise) / 100));
          const gstPaise = rupeesToPaise(billing.gstAmount || 0);
          const grandTotalPaise = rupeesToPaise(billing.grandTotal || 0);

          await Order.create(
            [
              {
                orderId: String(rawOrder.orderId).trim(),
                items: itemSnapshots,
                combo: {
                  applied: Boolean(billing.comboApplied),
                  comboQuantity: billing.comboApplied ? 1 : 0,
                  discountPerComboPaise: BILLING_CONSTANTS.COMBO_DISCOUNT_PAISE,
                  comboDiscountPaise
                },
                coupon: {
                  couponId: null,
                  code: billing.couponCode || null,
                  discountPercent: billing.couponApplied ? 10 : 0,
                  minSubtotalPaise: billing.couponApplied ? 30000 : 0,
                  couponDiscountPaise
                },
                subtotalPaise,
                discountPaise,
                taxablePaise,
                gstRatePercent: 5,
                gstPaise,
                grandTotalPaise,
                status: rawOrder.status === ORDER_STATUS.CANCELLED ? ORDER_STATUS.CANCELLED : ORDER_STATUS.CONFIRMED,
                createdAt: rawOrder.timestamp ? new Date(rawOrder.timestamp) : new Date()
              }
            ],
            { session }
          );

          summary.ordersImported += 1;
        }
      }

      await recordAuditLog({
        collectionName: "import",
        recordId: "phase1-migration",
        action: "IMPORT",
        oldValue: null,
        newValue: summary,
        session
      });
    });
  } finally {
    await session.endSession();
  }

  return summary;
};
