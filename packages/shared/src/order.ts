import { roundCurrency } from "./utils";

export type OrderLine = {
  sku: string;
  qty: number;
  unitPrice: number;
};

export type OrderSummary = {
  lines: OrderLine[];
  subtotal: number;
  tax: number;
  total: number;
};

export const summarizeOrder = (lines: OrderLine[], taxRate: number): OrderSummary => {
  const subtotal = roundCurrency(lines.reduce((sum, line) => sum + line.qty * line.unitPrice, 0));
  const tax = roundCurrency(subtotal * taxRate);
  const total = roundCurrency(subtotal + tax);

  return {
    lines,
    subtotal,
    tax,
    total,
  };
};
