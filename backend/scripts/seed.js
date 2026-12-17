import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";
import { BILLING_CONSTANTS } from "../config/constants.js";
import { Item } from "../models/Item.js";
import { Order } from "../models/Order.js";
import { Coupon } from "../models/Coupon.js";
import { AuditLog } from "../models/AuditLog.js";
import { IdempotencyKey } from "../models/IdempotencyKey.js";
import { rupeesToPaise } from "../utils/currency.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "../..");

const runSeed = async () => {
  await connectDB();

  // Sync schema indexes (including partial unique indexes)
  await Promise.all([
    Item.syncIndexes(),
    Order.syncIndexes(),
    Coupon.syncIndexes(),
    AuditLog.syncIndexes(),
    IdempotencyKey.syncIndexes()
  ]);

  // Reset database to initial sample state when intentionally executed
  await Promise.all([
    Item.deleteMany({}),
    Order.deleteMany({}),
    Coupon.deleteMany({}),
    AuditLog.deleteMany({}),
    IdempotencyKey.deleteMany({})
  ]);

  const menuPath = path.join(ROOT_DIR, "frontend", "menu.json");
  const rawJson = await fs.readFile(menuPath, "utf-8");
  const menuItems = JSON.parse(rawJson);

  const itemsToInsert = menuItems.map((raw) => ({
    slug: String(raw.id).toLowerCase().trim(),
    name: raw.name,
    category: raw.category || "General",
    description: raw.description || "",
    pricePaise: rupeesToPaise(raw.price),
    stock: Number(raw.stock) || 0,
    image: raw.image || "",
    isVeg: raw.isVeg !== undefined ? Boolean(raw.isVeg) : true,
    isDeleted: false
  }));

  await Item.insertMany(itemsToInsert);

  await Coupon.create({
    code: BILLING_CONSTANTS.DEFAULT_COUPON.CODE,
    discountPercent: BILLING_CONSTANTS.DEFAULT_COUPON.DISCOUNT_PERCENT,
    minSubtotalPaise: BILLING_CONSTANTS.DEFAULT_COUPON.MIN_SUBTOTAL_PAISE,
    isActive: true,
    isDeleted: false
  });

  console.log(
    `Seed reset completed: inserted ${itemsToInsert.length} menu items and coupon ${BILLING_CONSTANTS.DEFAULT_COUPON.CODE}.`
  );
  await disconnectDB();
};

runSeed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
