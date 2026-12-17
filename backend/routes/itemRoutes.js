import { Router } from "express";
import * as itemController from "../controllers/itemController.js";
import { idempotencyMiddleware } from "../middleware/idempotency.js";

const router = Router();

router.get("/", itemController.listItems);
router.get("/:id", itemController.getItem);
router.post("/", idempotencyMiddleware, itemController.createItem);
router.patch("/:id", itemController.updateItem);
router.put("/:id", itemController.updateItem);
router.delete("/:id", itemController.deleteItem);

export default router;
