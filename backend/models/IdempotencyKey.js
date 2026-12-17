import mongoose from "mongoose";
import { IDEMPOTENCY_TTL_SECONDS } from "../config/constants.js";

const idempotencyKeySchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      trim: true
    },
    requestMethod: {
      type: String,
      required: true,
      uppercase: true,
      trim: true
    },
    requestPath: {
      type: String,
      required: true,
      trim: true
    },
    requestHash: {
      type: String,
      required: true
    },
    status: {
      type: String,
      enum: ["IN_PROGRESS", "COMPLETED"],
      default: "IN_PROGRESS"
    },
    savedResponse: {
      statusCode: { type: Number, default: 200 },
      body: { type: mongoose.Schema.Types.Mixed, default: null }
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true
    }
  },
  {
    versionKey: false,
    collection: "idempotencykeys"
  }
);

idempotencyKeySchema.index(
  { key: 1, requestMethod: 1, requestPath: 1 },
  { unique: true }
);
idempotencyKeySchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: IDEMPOTENCY_TTL_SECONDS }
);

export const IdempotencyKey = mongoose.model("IdempotencyKey", idempotencyKeySchema);
