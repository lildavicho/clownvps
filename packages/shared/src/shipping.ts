import { roundCurrency } from "./utils";

export type ShippingRule = {
  minSubtotal: number;
  fee: number;
};

export const calculateShipping = (subtotal: number, rules: ShippingRule[]) => {
  const sorted = [...rules].sort((a, b) => b.minSubtotal - a.minSubtotal);
  const match = sorted.find((rule) => subtotal >= rule.minSubtotal);
  return roundCurrency(match ? match.fee : 0);
};
