export type ShippingRule = {
    minSubtotal: number;
    fee: number;
};
export declare const calculateShipping: (subtotal: number, rules: ShippingRule[]) => number;
//# sourceMappingURL=shipping.d.ts.map