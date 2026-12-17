import { asyncHandler } from "../utils/asyncHandler.js";
import * as importService from "../services/importService.js";

export const importData = asyncHandler(async (req, res) => {
  const summary = await importService.importPhase1Data(req.body);
  res.status(201).json({ success: true, data: summary });
});
