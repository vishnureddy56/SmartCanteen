import mongoose from "mongoose";

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, "Coupon code is required"],
      uppercase: true,
      trim: true
    },
    discountPercent: {
      type: Number,
      required: [true, "discountPercent is required"],
      min: [1, "discountPercent must be at least 1"],
      max: [100, "discountPercent cannot exceed 100"]
    },
    minSubtotalPaise: {
      type: Number,
      required: [true, "minSubtotalPaise is required"],
      min: [0, "minSubtotalPaise cannot be negative"],
      validate: {
        validator: Number.isInteger,
        message: "minSubtotalPaise must be an integer"
      }
    },
    isActive: {
      type: Boolean,
      default: true
    },
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    collection: "coupons"
  }
);

couponSchema.index(
  { code: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } }
);

export const Coupon = mongoose.model("Coupon", couponSchema);
