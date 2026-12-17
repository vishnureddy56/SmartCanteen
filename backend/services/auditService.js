import { AuditLog } from "../models/AuditLog.js";

/**
 * Record an immutable audit log entry (optionally inside a Mongoose session).
 * @param {object} params
 * @param {"items"|"orders"|"coupons"|"import"} params.collectionName
 * @param {string} params.recordId
 * @param {"CREATE"|"UPDATE"|"DELETE"|"STOCK_DEDUCT"|"STOCK_RESTORE"|"CANCEL"|"IMPORT"} params.action
 * @param {*} [params.oldValue=null]
 * @param {*} [params.newValue=null]
 * @param {import("mongoose").ClientSession|null} [params.session=null]
 */
export const recordAuditLog = async ({
  collectionName,
  recordId,
  action,
  oldValue = null,
  newValue = null,
  session = null
}) => {
  const payload = {
    collectionName,
    recordId: String(recordId),
    action,
    oldValue,
    newValue,
    timestamp: new Date()
  };

  if (session) {
    await AuditLog.create([payload], { session });
  } else {
    await AuditLog.create(payload);
  }
};

/**
 * Query audit logs, optionally filtered by recordId and/or collectionName.
 */
export const getAuditLogs = async ({ recordId, collectionName, limit = 100 } = {}) => {
  const filter = {};
  if (recordId) filter.recordId = String(recordId).trim();
  if (collectionName) filter.collectionName = String(collectionName).trim();

  return AuditLog.find(filter)
    .sort({ timestamp: -1 })
    .limit(Math.min(Number(limit) || 100, 500))
    .lean();
};
