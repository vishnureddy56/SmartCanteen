import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    collectionName: {
      type: String,
      required: true,
      enum: ["items", "orders", "coupons", "import"]
    },
    recordId: {
      type: String,
      required: true,
      trim: true
    },
    action: {
      type: String,
      required: true,
      enum: ["CREATE", "UPDATE", "DELETE", "STOCK_DEDUCT", "STOCK_RESTORE", "CANCEL", "IMPORT"]
    },
    oldValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    timestamp: {
      type: Date,
      default: Date.now,
      immutable: true
    }
  },
  {
    versionKey: false,
    collection: "auditlogs"
  }
);

auditLogSchema.index({ recordId: 1, timestamp: -1 });
auditLogSchema.index({ collectionName: 1, timestamp: -1 });

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
