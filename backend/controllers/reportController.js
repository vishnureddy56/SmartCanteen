import { asyncHandler } from "../utils/asyncHandler.js";
import * as reportService from "../services/reportService.js";

export const getSalesReport = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const report = await reportService.getSalesReport({ from, to });
  res.json({ success: true, data: report });
});
