export type StockStatus = "ok" | "low" | "out";

export const getStockStatus = (quantity: number, lowThreshold = 5): StockStatus => {
  if (quantity <= 0) return "out";
  if (quantity <= lowThreshold) return "low";
  return "ok";
};
