import { Router } from "express";
import * as auditLogController from "../controllers/auditLogController.js";

const router = Router();

router.get("/", auditLogController.listAuditLogs);

export default router;
