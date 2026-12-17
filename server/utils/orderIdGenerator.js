import crypto from "crypto";

/**
 * Generate a collision-resistant human-readable Order ID: ORD-YYYYMMDD-XXXXXX
 * @returns {string}
 */
export const generateOrderId = () => {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const randomPart = crypto.randomInt(100000, 999999);
  return `ORD-${datePart}-${randomPart}`;
};
