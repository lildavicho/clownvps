import { create } from "zustand";

export type CartItem = {
  id: string;
  variantId: string;
  name: string;
  sku: string;
  barcode?: string;
  price: number;
  qty: number;
};

type PosState = {
  lastScan: string | null;
  scanHistory: string[];
  cartItems: CartItem[];
  setScan: (code: string) => void;
  clearScans: () => void;
  addItem: (item: Omit<CartItem, "id" | "qty"> & { qty?: number }) => void;
  setItemQty: (id: string, qty: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
};

const createId = () => crypto.randomUUID();

export const usePosStore = create<PosState>((set) => ({
  lastScan: null,
  scanHistory: [],
  cartItems: [],
  setScan: (code) =>
    set((state) => ({
      lastScan: code,
      scanHistory: [code, ...state.scanHistory].slice(0, 25),
    })),
  clearScans: () =>
    set({
      lastScan: null,
      scanHistory: [],
    }),
  addItem: (item) =>
    set((state) => {
      const existing = state.cartItems.find((cart) => cart.variantId === item.variantId);
      if (existing) {
        return {
          cartItems: state.cartItems.map((cart) =>
            cart.id === existing.id
              ? { ...cart, qty: cart.qty + (item.qty ?? 1) }
              : cart
          ),
        };
      }
      return {
        cartItems: [
          ...state.cartItems,
          {
            id: createId(),
            variantId: item.variantId,
            name: item.name,
            sku: item.sku,
            barcode: item.barcode,
            price: item.price,
            qty: item.qty ?? 1,
          },
        ],
      };
    }),
  setItemQty: (id, qty) =>
    set((state) => ({
      cartItems: state.cartItems.map((item) =>
        item.id === id ? { ...item, qty: Math.max(1, qty) } : item
      ),
    })),
  removeItem: (id) =>
    set((state) => ({
      cartItems: state.cartItems.filter((item) => item.id !== id),
    })),
  clearCart: () => set({ cartItems: [] }),
}));
