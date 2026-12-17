import { asyncHandler } from "../utils/asyncHandler.js";
import * as auditService from "../services/auditService.js";

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { recordId, collectionName, limit } = req.query;
  const logs = await auditService.getAuditLogs({ recordId, collectionName, limit });
  res.json({ success: true, data: logs });
});
