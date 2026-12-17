import mongoose from "mongoose";
import { Item } from "../models/Item.js";
import { Order } from "../models/Order.js";
import { Coupon } from "../models/Coupon.js";
import { ORDER_STATUS } from "../config/constants.js";
import { AppError } from "../utils/AppError.js";
import { generateOrderId } from "../utils/orderIdGenerator.js";
import { calculateOrderBill } from "./billingService.js";
import { recordAuditLog } from "./auditService.js";

/**
 * Merge duplicate item entries from request payload and validate quantities.
 */
const normalizeRequestedItems = (rawItems) => {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "At least one item is required to place an order.");
  }

  const merged = new Map();
  for (const entry of rawItems) {
    const key = String(entry?.itemId || entry?.id || entry?.slug || "").trim();
    const qty = Number(entry?.quantity);

    if (!key) {
      throw new AppError(400, "VALIDATION_ERROR", "Each order item must specify itemId.");
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new AppError(400, "VALIDATION_ERROR", `Quantity for "${key}" must be a positive integer.`);
    }

    merged.set(key, (merged.get(key) || 0) + qty);
  }

  return Array.from(merged.entries()).map(([identifier, quantity]) => ({ identifier, quantity }));
};

/**
 * List orders (excludes soft-deleted).
 */
export const listOrders = async ({ status, limit = 100, page = 1 } = {}) => {
  const filter = { isDeleted: false };
  if (status && Object.values(ORDER_STATUS).includes(status)) {
    filter.status = status;
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const safePage = Math.max(Number(page) || 1, 1);

  return Order.find(filter)
    .sort({ createdAt: -1 })
    .skip((safePage - 1) * safeLimit)
    .limit(safeLimit)
    .lean();
};

/**
 * Place a new order atomically using MongoDB transaction & conditional stock deduction.
 */
export const placeOrder = async ({ items, couponCode = null }) => {
  const requestedItems = normalizeRequestedItems(items);
  const session = await mongoose.startSession();

  let createdOrder = null;

  try {
    await session.withTransaction(async () => {
      const itemSnapshots = [];

      for (const reqItem of requestedItems) {
        const lookupFilter = mongoose.Types.ObjectId.isValid(reqItem.identifier)
          ? { _id: reqItem.identifier, isDeleted: false }
          : { slug: reqItem.identifier.toLowerCase(), isDeleted: false };

        const existingItem = await Item.findOne(lookupFilter).session(session);
        if (!existingItem) {
          throw new AppError(404, "NOT_FOUND", `Menu item "${reqItem.identifier}" not found.`);
        }

        const oldStock = existingItem.stock;

        // Atomic conditional stock deduction prevents overselling under concurrency
        const updatedItem = await Item.findOneAndUpdate(
          { _id: existingItem._id, isDeleted: false, stock: { $gte: reqItem.quantity } },
          { $inc: { stock: -reqItem.quantity } },
          { session, new: true }
        );

        if (!updatedItem) {
          throw new AppError(
            409,
            "OUT_OF_STOCK",
            `Only ${oldStock} ${existingItem.name}(s) remaining in stock.`
          );
        }

        itemSnapshots.push({
          itemId: updatedItem._id,
          slug: updatedItem.slug,
          name: updatedItem.name,
          quantity: reqItem.quantity,
          pricePaise: updatedItem.pricePaise,
          lineTotalPaise: updatedItem.pricePaise * reqItem.quantity
        });

        await recordAuditLog({
          collectionName: "items",
          recordId: updatedItem._id,
          action: "STOCK_DEDUCT",
          oldValue: { stock: oldStock },
          newValue: { stock: updatedItem.stock, deducted: reqItem.quantity },
          session
        });
      }

      let couponDoc = null;
      if (couponCode && String(couponCode).trim()) {
        const normalizedCode = String(couponCode).trim().toUpperCase();
        couponDoc = await Coupon.findOne({
          code: normalizedCode,
          isActive: true,
          isDeleted: false
        })
          .session(session)
          .lean();

        if (!couponDoc) {
          throw new AppError(400, "VALIDATION_ERROR", `Invalid or inactive coupon code "${normalizedCode}".`);
        }
      }

      const billing = calculateOrderBill({
        itemSnapshots,
        coupon: couponDoc
      });

      const [order] = await Order.create(
        [
          {
            orderId: generateOrderId(),
            items: itemSnapshots,
            combo: billing.combo,
            coupon: billing.coupon,
            subtotalPaise: billing.subtotalPaise,
            discountPaise: billing.discountPaise,
            taxablePaise: billing.taxablePaise,
            gstRatePercent: billing.gstRatePercent,
            gstPaise: billing.gstPaise,
            grandTotalPaise: billing.grandTotalPaise,
            status: ORDER_STATUS.CONFIRMED
          }
        ],
        { session }
      );

      await recordAuditLog({
        collectionName: "orders",
        recordId: order._id,
        action: "CREATE",
        oldValue: null,
        newValue: order.toObject(),
        session
      });

      createdOrder = order.toObject();
    });
  } finally {
    await session.endSession();
  }

  return createdOrder;
};

/**
 * Cancel a Confirmed order and atomically restore item stock.
 */
export const cancelOrder = async (idOrOrderId) => {
  const session = await mongoose.startSession();
  let cancelledOrder = null;

  try {
    await session.withTransaction(async () => {
      const idFilter = mongoose.Types.ObjectId.isValid(idOrOrderId)
        ? { _id: idOrOrderId, isDeleted: false }
        : { orderId: String(idOrOrderId).trim(), isDeleted: false };

      const prevOrder = await Order.findOneAndUpdate(
        { ...idFilter, status: ORDER_STATUS.CONFIRMED },
        { $set: { status: ORDER_STATUS.CANCELLED, cancelledAt: new Date() } },
        { session, new: false }
      );

      if (!prevOrder) {
        const existing = await Order.findOne(idFilter).session(session).lean();
        if (!existing) {
          throw new AppError(404, "NOT_FOUND", "Order not found.");
        }
        throw new AppError(409, "ALREADY_CANCELLED", `Order ${existing.orderId} is already cancelled.`);
      }

      for (const item of prevOrder.items) {
        if (!item.itemId) continue;

        const restored = await Item.findOneAndUpdate(
          { _id: item.itemId },
          { $inc: { stock: item.quantity } },
          { session, new: true }
        );

        if (restored) {
          await recordAuditLog({
            collectionName: "items",
            recordId: restored._id,
            action: "STOCK_RESTORE",
            oldValue: { stock: restored.stock - item.quantity },
            newValue: { stock: restored.stock, restored: item.quantity, orderId: prevOrder.orderId },
            session
          });
        }
      }

      const updated = await Order.findById(prevOrder._id).session(session).lean();

      await recordAuditLog({
        collectionName: "orders",
        recordId: prevOrder._id,
        action: "CANCEL",
        oldValue: { status: prevOrder.status },
        newValue: { status: ORDER_STATUS.CANCELLED, cancelledAt: updated.cancelledAt },
        session
      });

      cancelledOrder = updated;
    });
  } finally {
    await session.endSession();
  }

  return cancelledOrder;
};
