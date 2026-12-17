import mongoose from "mongoose";
import { Item } from "../models/Item.js";
import { AppError } from "../utils/AppError.js";
import { recordAuditLog } from "./auditService.js";

const toSlug = (name) =>
  String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildItemFilter = (idOrSlug, includeDeleted = false) => {
  const base = includeDeleted ? {} : { isDeleted: false };
  if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
    return { ...base, _id: idOrSlug };
  }
  return { ...base, slug: String(idOrSlug).toLowerCase().trim() };
};

export const listItems = async () => {
  return Item.find({ isDeleted: false }).sort({ createdAt: 1 }).lean();
};

export const getItemById = async (idOrSlug) => {
  const item = await Item.findOne(buildItemFilter(idOrSlug)).lean();
  if (!item) {
    throw new AppError(404, "NOT_FOUND", "Menu item not found.");
  }
  return item;
};

export const createItem = async (payload) => {
  const name = String(payload.name || "").trim();
  const slug = payload.slug ? toSlug(payload.slug) : toSlug(name);

  if (!name || !slug) {
    throw new AppError(400, "VALIDATION_ERROR", "Valid item name is required.");
  }

  const pricePaise = Number(payload.pricePaise);
  const stock = Number(payload.stock);

  if (!Number.isInteger(pricePaise) || pricePaise < 1) {
    throw new AppError(400, "VALIDATION_ERROR", "pricePaise must be a positive integer.");
  }
  if (!Number.isInteger(stock) || stock < 0) {
    throw new AppError(400, "VALIDATION_ERROR", "stock must be a non-negative integer.");
  }

  const existing = await Item.findOne({
    isDeleted: false,
    $or: [
      { slug },
      { name: { $regex: new RegExp(`^${escapeRegex(name)}$`, "i") } }
    ]
  }).lean();

  if (existing) {
    throw new AppError(409, "DUPLICATE", `An active item named "${name}" already exists.`);
  }

  const created = await Item.create({
    slug,
    name,
    category: payload.category ? String(payload.category).trim() : "General",
    description: payload.description ? String(payload.description).trim() : "",
    pricePaise,
    stock,
    image: payload.image ? String(payload.image).trim() : "",
    isVeg: payload.isVeg !== undefined ? Boolean(payload.isVeg) : true,
    isDeleted: false
  });

  await recordAuditLog({
    collectionName: "items",
    recordId: created._id,
    action: "CREATE",
    oldValue: null,
    newValue: created.toObject()
  });

  return created.toObject();
};

export const updateItem = async (idOrSlug, updates) => {
  const existing = await Item.findOne(buildItemFilter(idOrSlug));
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Menu item not found.");
  }

  const oldSnapshot = existing.toObject();

  if (updates.name !== undefined) {
    const nextName = String(updates.name).trim();
    if (!nextName) {
      throw new AppError(400, "VALIDATION_ERROR", "Item name cannot be empty.");
    }
    const dup = await Item.findOne({
      _id: { $ne: existing._id },
      isDeleted: false,
      name: { $regex: new RegExp(`^${escapeRegex(nextName)}$`, "i") }
    }).lean();
    if (dup) {
      throw new AppError(409, "DUPLICATE", `An active item named "${nextName}" already exists.`);
    }
    existing.name = nextName;
  }

  if (updates.pricePaise !== undefined) {
    const pricePaise = Number(updates.pricePaise);
    if (!Number.isInteger(pricePaise) || pricePaise < 1) {
      throw new AppError(400, "VALIDATION_ERROR", "pricePaise must be a positive integer.");
    }
    existing.pricePaise = pricePaise;
  }

  if (updates.stock !== undefined) {
    const stock = Number(updates.stock);
    if (!Number.isInteger(stock) || stock < 0) {
      throw new AppError(400, "VALIDATION_ERROR", "stock must be a non-negative integer.");
    }
    existing.stock = stock;
  }

  const simpleFields = ["category", "description", "image", "isVeg"];
  for (const field of simpleFields) {
    if (updates[field] !== undefined) {
      existing[field] = updates[field];
    }
  }

  if (updates.slug !== undefined) {
    existing.slug = toSlug(updates.slug);
  }

  await existing.save();

  await recordAuditLog({
    collectionName: "items",
    recordId: existing._id,
    action: "UPDATE",
    oldValue: oldSnapshot,
    newValue: existing.toObject()
  });

  return existing.toObject();
};

export const softDeleteItem = async (idOrSlug) => {
  const existing = await Item.findOne(buildItemFilter(idOrSlug));
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Menu item not found.");
  }

  const oldSnapshot = existing.toObject();
  existing.isDeleted = true;
  await existing.save();

  await recordAuditLog({
    collectionName: "items",
    recordId: existing._id,
    action: "DELETE",
    oldValue: oldSnapshot,
    newValue: existing.toObject()
  });

  return { id: existing._id, slug: existing.slug, isDeleted: true };
};
