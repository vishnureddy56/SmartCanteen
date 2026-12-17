import mongoose from "mongoose";
import { BILLING_CONSTANTS, ORDER_STATUS } from "../config/constants.js";

const orderItemSnapshotSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      default: null
    },
    slug: {
      type: String,
      required: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, "Quantity must be at least 1"],
      validate: {
        validator: Number.isInteger,
        message: "quantity must be an integer"
      }
    },
    pricePaise: {
      type: Number,
      required: true,
      min: [0, "pricePaise cannot be negative"],
      validate: {
        validator: Number.isInteger,
        message: "pricePaise must be an integer"
      }
    },
    lineTotalPaise: {
      type: Number,
      required: true,
      min: [0, "lineTotalPaise cannot be negative"],
      validate: {
        validator: Number.isInteger,
        message: "lineTotalPaise must be an integer"
      }
    }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      trim: true
    },
    items: {
      type: [orderItemSnapshotSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "Order must contain at least one item"
      }
    },
    combo: {
      applied: { type: Boolean, default: false },
      comboQuantity: {
        type: Number,
        default: 0,
        min: 0,
        validate: {
          validator: Number.isInteger,
          message: "comboQuantity must be an integer"
        }
      },
      discountPerComboPaise: {
        type: Number,
        default: BILLING_CONSTANTS.COMBO_DISCOUNT_PAISE,
        min: 0
      },
      comboDiscountPaise: {
        type: Number,
        default: 0,
        min: 0
      },
      comboPricePaise: {
        type: Number,
        default: BILLING_CONSTANTS.COMBO_FIXED_PRICE_PAISE,
        min: 0
      }
    },
    coupon: {
      couponId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Coupon",
        default: null
      },
      code: {
        type: String,
        default: null,
        uppercase: true,
        trim: true
      },
      discountPercent: { type: Number, default: 0, min: 0, max: 100 },
      minSubtotalPaise: { type: Number, default: 0, min: 0 },
      couponDiscountPaise: { type: Number, default: 0, min: 0 }
    },
    subtotalPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: "subtotalPaise must be an integer" }
    },
    discountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: "discountPaise must be an integer" }
    },
    taxablePaise: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: "taxablePaise must be an integer" }
    },
    gstRatePercent: {
      type: Number,
      required: true,
      default: BILLING_CONSTANTS.GST_RATE_PERCENT
    },
    gstPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: "gstPaise must be an integer" }
    },
    grandTotalPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: "grandTotalPaise must be an integer" }
    },
    status: {
      type: String,
      enum: Object.values(ORDER_STATUS),
      default: ORDER_STATUS.CONFIRMED
    },
    cancelledAt: {
      type: Date,
      default: null
    },
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    collection: "orders"
  }
);

orderSchema.index({ orderId: 1 }, { unique: true });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ isDeleted: 1, status: 1, createdAt: -1 });

export const Order = mongoose.model("Order", orderSchema);
