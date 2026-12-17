/**
 * Convert Rupees to integer paise safely.
 * @param {number} rupees
 * @returns {number}
 */
export const rupeesToPaise = (rupees) => Math.round(Number(rupees || 0) * 100);

/**
 * Convert integer paise to Rupees (2 decimals).
 * @param {number} paise
 * @returns {number}
 */
export const paiseToRupees = (paise) => Math.round(Number(paise || 0)) / 100;
