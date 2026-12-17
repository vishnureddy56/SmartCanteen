import { Router } from "express";
import * as importController from "../controllers/importController.js";
import { idempotencyMiddleware } from "../middleware/idempotency.js";

const router = Router();

router.post("/", idempotencyMiddleware, importController.importData);

export default router;
