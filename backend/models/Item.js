import mongoose from "mongoose";

const itemSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: [true, "Item slug is required"],
      trim: true,
      lowercase: true
    },
    name: {
      type: String,
      required: [true, "Item name is required"],
      trim: true,
      maxlength: [100, "Item name cannot exceed 100 characters"]
    },
    category: {
      type: String,
      required: true,
      trim: true,
      default: "General"
    },
    description: {
      type: String,
      trim: true,
      default: ""
    },
    pricePaise: {
      type: Number,
      required: [true, "pricePaise is required"],
      min: [1, "pricePaise must be at least 1 paise"],
      validate: {
        validator: Number.isInteger,
        message: "pricePaise must be an integer"
      }
    },
    stock: {
      type: Number,
      required: [true, "stock is required"],
      min: [0, "stock cannot be negative"],
      validate: {
        validator: Number.isInteger,
        message: "stock must be an integer"
      }
    },
    image: {
      type: String,
      trim: true,
      default: ""
    },
    isVeg: {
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
    collection: "items"
  }
);

itemSchema.index(
  { name: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } }
);
itemSchema.index(
  { slug: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } }
);
itemSchema.index({ isDeleted: 1, name: 1 });

export const Item = mongoose.model("Item", itemSchema);
