import { Router } from "express";
import * as orderController from "../controllers/orderController.js";
import { idempotencyMiddleware } from "../middleware/idempotency.js";

const router = Router();

router.get("/", orderController.listOrders);
router.post("/", idempotencyMiddleware, orderController.createOrder);
router.patch("/:id/cancel", idempotencyMiddleware, orderController.cancelOrder);

export default router;
