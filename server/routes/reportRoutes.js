import { Router } from "express";
import * as reportController from "../controllers/reportController.js";

const router = Router();

router.get("/sales", reportController.getSalesReport);

export default router;
