import { asyncHandler } from "../utils/asyncHandler.js";
import * as itemService from "../services/itemService.js";

export const listItems = asyncHandler(async (req, res) => {
  const includeDeleted = req.query.includeDeleted === "true";
  const items = await itemService.listItems({ includeDeleted });
  res.json({ success: true, data: items });
});

export const getItem = asyncHandler(async (req, res) => {
  const item = await itemService.getItemById(req.params.id);
  res.json({ success: true, data: item });
});

export const createItem = asyncHandler(async (req, res) => {
  const item = await itemService.createItem(req.body);
  res.status(201).json({ success: true, data: item });
});

export const updateItem = asyncHandler(async (req, res) => {
  const item = await itemService.updateItem(req.params.id, req.body);
  res.json({ success: true, data: item });
});

export const deleteItem = asyncHandler(async (req, res) => {
  const result = await itemService.softDeleteItem(req.params.id);
  res.json({ success: true, data: result });
});
