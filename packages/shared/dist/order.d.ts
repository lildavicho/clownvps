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
export declare const summarizeOrder: (lines: OrderLine[], taxRate: number) => OrderSummary;
//# sourceMappingURL=order.d.ts.map