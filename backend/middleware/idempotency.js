import crypto from "crypto";
import { IdempotencyKey } from "../models/IdempotencyKey.js";
import { AppError } from "../utils/AppError.js";

const hashRequestBody = (body) =>
  crypto.createHash("sha256").update(JSON.stringify(body || {})).digest("hex");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Race-free Idempotency middleware for mutating endpoints.
 * Atomically claims the key BEFORE executing the handler so simultaneous
 * requests with the same Idempotency-Key never execute twice.
 */
export const idempotencyMiddleware = async (req, res, next) => {
  const key = req.get("Idempotency-Key")?.trim();
  if (!key) {
    return next();
  }

  const requestMethod = req.method.toUpperCase();
  const requestPath = req.originalUrl.split("?")[0];
  const requestHash = hashRequestBody(req.body);

  let lockDoc = null;
  try {
    lockDoc = await IdempotencyKey.create({
      key,
      requestMethod,
      requestPath,
      requestHash,
      status: "IN_PROGRESS"
    });
  } catch (error) {
    if (error?.code !== 11000) {
      return next(error);
    }

    // Another request already claimed this key: wait briefly if it's still IN_PROGRESS
    for (let attempt = 0; attempt < 25; attempt++) {
      const existing = await IdempotencyKey.findOne({ key, requestMethod, requestPath }).lean();
      if (!existing) break;

      if (existing.requestHash !== requestHash) {
        return next(
          new AppError(
            409,
            "DUPLICATE",
            "Idempotency-Key was already used with a different request payload."
          )
        );
      }

      if (existing.status === "COMPLETED" && existing.savedResponse?.body) {
        return res.status(existing.savedResponse.statusCode).json(existing.savedResponse.body);
      }

      await sleep(100);
    }

    return next(
      new AppError(
        409,
        "DUPLICATE",
        "A request with this Idempotency-Key is currently in progress. Please retry shortly."
      )
    );
  }

  // We own the lock: intercept res.json to save the final response
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    const statusCode = res.statusCode || 200;
    if (statusCode < 500) {
      IdempotencyKey.updateOne(
        { _id: lockDoc._id },
        {
          $set: {
            status: "COMPLETED",
            savedResponse: { statusCode, body }
          }
        }
      ).catch((err) => {
        console.warn("Failed to finalize idempotency key:", err.message);
      });
    } else {
      IdempotencyKey.deleteOne({ _id: lockDoc._id }).catch(() => {});
    }
    return originalJson(body);
  };

  return next();
};
