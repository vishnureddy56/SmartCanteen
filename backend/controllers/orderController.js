import { asyncHandler } from "../utils/asyncHandler.js";
import * as orderService from "../services/orderService.js";

export const listOrders = asyncHandler(async (req, res) => {
  const { status, limit, page } = req.query;
  const orders = await orderService.listOrders({ status, limit, page });
  res.json({ success: true, data: orders });
});

export const createOrder = asyncHandler(async (req, res) => {
  const order = await orderService.placeOrder(req.body);
  res.status(201).json({ success: true, data: order });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await orderService.cancelOrder(req.params.id);
  res.json({ success: true, data: order });
});
