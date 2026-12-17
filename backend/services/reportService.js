import { Order } from "../models/Order.js";
import { Item } from "../models/Item.js";
import { ORDER_STATUS } from "../config/constants.js";

/**
 * Compute live sales report using MongoDB aggregation pipelines.
 * - Excludes cancelled and soft-deleted orders from revenue and quantities sold.
 * - Counts placed (Confirmed) and cancelled orders separately.
 * - Does NOT compute item-wise revenue or top-seller by revenue (combo prices cannot be split fairly).
 */
export const getSalesReport = async ({ from, to } = {}) => {
  const baseDateFilter = {};
  if (from || to) {
    baseDateFilter.createdAt = {};
    if (from) baseDateFilter.createdAt.$gte = new Date(from);
    if (to) baseDateFilter.createdAt.$lte = new Date(to);
  }

  const confirmedMatch = {
    isDeleted: false,
    status: ORDER_STATUS.CONFIRMED,
    ...baseDateFilter
  };

  const statusCountsPipeline = [
    { $match: { isDeleted: false, ...baseDateFilter } },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        revenuePaise: { $sum: "$grandTotalPaise" }
      }
    }
  ];

  const itemQuantityPipeline = [
    { $match: confirmedMatch },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.slug",
        itemId: { $first: "$items.itemId" },
        name: { $first: "$items.name" },
        pricePaise: { $last: "$items.pricePaise" },
        quantitySold: { $sum: "$items.quantity" }
      }
    },
    { $sort: { quantitySold: -1, name: 1 } }
  ];

  const [statusCounts, itemAgg, activeItems] = await Promise.all([
    Order.aggregate(statusCountsPipeline),
    Order.aggregate(itemQuantityPipeline),
    Item.find({ isDeleted: false }).sort({ createdAt: 1 }).lean()
  ]);

  const confirmedGroup = statusCounts.find((s) => s._id === ORDER_STATUS.CONFIRMED);
  const cancelledGroup = statusCounts.find((s) => s._id === ORDER_STATUS.CANCELLED);

  const statsBySlug = new Map(itemAgg.map((entry) => [entry._id, entry]));
  for (const menuItem of activeItems) {
    if (!statsBySlug.has(menuItem.slug)) {
      statsBySlug.set(menuItem.slug, {
        _id: menuItem.slug,
        itemId: menuItem._id,
        name: menuItem.name,
        pricePaise: menuItem.pricePaise,
        quantitySold: 0
      });
    } else {
      const existing = statsBySlug.get(menuItem.slug);
      existing.name = menuItem.name;
      existing.pricePaise = menuItem.pricePaise;
    }
  }

  const itemBreakdown = Array.from(statsBySlug.values()).map((entry) => ({
    slug: entry._id,
    itemId: entry.itemId,
    name: entry.name,
    pricePaise: entry.pricePaise,
    quantitySold: entry.quantitySold
  }));

  const totalQuantitySold = itemBreakdown.reduce((sum, item) => sum + item.quantitySold, 0);

  return {
    totalOrders: confirmedGroup?.count || 0,
    cancelledOrders: cancelledGroup?.count || 0,
    totalQuantitySold,
    totalRevenuePaise: confirmedGroup?.revenuePaise || 0,
    itemBreakdown
  };
};
