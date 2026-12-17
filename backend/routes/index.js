import { Router } from "express";
import itemRoutes from "./itemRoutes.js";
import orderRoutes from "./orderRoutes.js";
import reportRoutes from "./reportRoutes.js";
import importRoutes from "./importRoutes.js";
import auditLogRoutes from "./auditLogRoutes.js";

const router = Router();

router.get("/health", (req, res) => {
  res.json({ success: true, data: { status: "ok", timestamp: new Date().toISOString() } });
});

router.use("/items", itemRoutes);
router.use("/orders", orderRoutes);
router.use("/reports", reportRoutes);
router.use("/import", importRoutes);
router.use("/auditlogs", auditLogRoutes);

export default router;
