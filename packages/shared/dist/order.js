import { roundCurrency } from "./utils";
export const summarizeOrder = (lines, taxRate) => {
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
