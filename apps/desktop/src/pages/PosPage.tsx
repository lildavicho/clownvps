import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
  AlertCircle,
  Barcode,
  CheckCircle,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import {
  Modal,
  ModalBody,
  ModalClose,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useScannerBuffer } from "@/hooks/useScannerBuffer";
import { saveSaleOffline } from "@/lib/db/localDB";
import { formatCurrency } from "@/lib/export";
import { api, ApiRequestError, type InventoryItem, type Product } from "@/lib/api";
import { usePosStore, type CartItem } from "@/store/posStore";
import { getSessionContext } from "@/sync/session";

type PosVariant = {
  variantId: string;
  name: string;
  sku: string;
  price: number;
  stock: number | null;
};

type PaymentMethod = "efectivo" | "transferencia" | "tarjeta";

const CartRow = memo(
  ({
    item,
    maxStock,
    onQtyChange,
    onRemove,
  }: {
    item: CartItem;
    maxStock: number | null;
    onQtyChange: (id: string, qty: number) => void;
    onRemove: (id: string) => void;
  }) => {
    const atMax = maxStock !== null && item.qty >= maxStock;

    return (
      <div className="flex items-center justify-between rounded-xl bg-panel-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-text">{item.name}</p>
          <p className="flex items-center gap-2 text-xs text-muted">
            <span>{item.sku}</span>
            {atMax ? (
              <Badge variant="warn" className="text-[10px]">
                Máx
              </Badge>
            ) : null}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => onQtyChange(item.id, Math.max(1, item.qty - 1))}
              disabled={item.qty <= 1}
            >
              <Minus className="h-3 w-3" />
            </Button>
            <span className="w-8 text-center text-sm font-semibold">{item.qty}</span>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => onQtyChange(item.id, maxStock === null ? item.qty + 1 : Math.min(maxStock, item.qty + 1))}
              disabled={atMax}
            >
              <Plus className="h-3 w-3" />
            </Button>
          </div>
          <span className="w-20 text-right text-sm font-semibold text-accent">{formatCurrency(item.price * item.qty)}</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-danger hover:bg-danger-light"
            onClick={() => onRemove(item.id)}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
    );
  }
);

CartRow.displayName = "CartRow";

function normalizeStock(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

export const PosPage = () => {
  const scannerRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const session = useMemo(() => getSessionContext(), []);
  const branchId = session.branchId ?? undefined;

  const [scanInput, setScanInput] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMode, setPaymentMode] = useState<"simple" | "mixed">("simple");
  const [mixedCash, setMixedCash] = useState<string>("");
  const [mixedTransfer, setMixedTransfer] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const cartItems = usePosStore((s) => s.cartItems);
  const addItem = usePosStore((s) => s.addItem);
  const setItemQty = usePosStore((s) => s.setItemQty);
  const removeItem = usePosStore((s) => s.removeItem);
  const clearCart = usePosStore((s) => s.clearCart);

  const productsQuery = useQuery({
    queryKey: ["products"],
    queryFn: async (): Promise<Product[]> => {
      const response = await api.products.getAll();
      return response.data ?? [];
    },
    refetchOnWindowFocus: false,
  });

  const inventoryQuery = useQuery({
    queryKey: ["inventory", branchId ?? "default"],
    queryFn: async (): Promise<InventoryItem[] | null> => {
      try {
        const response = await api.inventory.getAll({ branch_id: branchId });
        return response.data ?? [];
      } catch (error: unknown) {
        if (error instanceof ApiRequestError && error.status === 403) {
          return null;
        }
        throw error;
      }
    },
    refetchOnWindowFocus: false,
  });

  const stockByVariantId = useMemo(() => {
    const map = new Map<string, number>();
    const rows = inventoryQuery.data;
    if (!rows) return map;
    rows.forEach((row) => map.set(row.variant_id, normalizeStock(row.stock)));
    return map;
  }, [inventoryQuery.data]);

  const variants: PosVariant[] = useMemo(() => {
    const list: PosVariant[] = [];
    const products = productsQuery.data ?? [];

    for (const product of products) {
      for (const variant of product.variants ?? []) {
        const sku = (variant.sku ?? "").trim();
        if (!sku) continue;
        const stock = stockByVariantId.has(variant.id) ? (stockByVariantId.get(variant.id) ?? 0) : null;
        list.push({
          variantId: variant.id,
          name: product.name,
          sku,
          price: Number(variant.price),
          stock,
        });
      }
    }

    list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [productsQuery.data, stockByVariantId]);

  const cartTotal = useMemo(() => cartItems.reduce((sum, item) => sum + item.price * item.qty, 0), [cartItems]);
  const itemCount = useMemo(() => cartItems.reduce((sum, item) => sum + item.qty, 0), [cartItems]);

  const focusScanner = useCallback(() => {
    window.setTimeout(() => scannerRef.current?.focus(), 50);
  }, []);

  const canAddVariant = useCallback(
    (variant: PosVariant): { ok: boolean; reason?: string } => {
      const existingQty = cartItems.find((i) => i.variantId === variant.variantId)?.qty ?? 0;
      if (variant.stock === null) return { ok: true };
      if (variant.stock <= 0) return { ok: false, reason: "Sin stock" };
      if (existingQty >= variant.stock) return { ok: false, reason: `Solo hay ${variant.stock} disponibles` };
      return { ok: true };
    },
    [cartItems]
  );

  const handleScan = useCallback(
    (code: string) => {
      const needle = code.trim().toLowerCase();
      if (!needle) return;

      const variant = variants.find((p) => p.sku.toLowerCase() === needle);
      if (!variant) {
        toast({
          title: "Producto no encontrado",
          description: `Código: ${code}`,
          variant: "warning",
        });
        setScanInput("");
        return;
      }

      const allowed = canAddVariant(variant);
      if (!allowed.ok) {
        toast({
          title: "No se puede agregar",
          description: allowed.reason ?? "Sin stock",
          variant: "warning",
        });
        setScanInput("");
        return;
      }

      addItem({ variantId: variant.variantId, name: variant.name, sku: variant.sku, price: variant.price });
      toast({ title: "Agregado", description: variant.name });
      setScanInput("");
    },
    [addItem, canAddVariant, toast, variants]
  );

  useScannerBuffer(handleScan, { minLength: 3, timeoutMs: 120 });

  useKeyboardShortcuts([
    { key: "F2", handler: () => setSearchOpen(true) },
    { key: "F4", handler: () => cartItems.length > 0 && setPaymentOpen(true) },
    {
      key: "Escape",
      handler: () => {
        setPaymentOpen(false);
        setSearchOpen(false);
        focusScanner();
      },
    },
    { key: "l", ctrl: true, handler: () => focusScanner(), preventDefault: true },
  ]);

  useEffect(() => {
    focusScanner();
  }, [focusScanner]);

  const createSale = async (payments: Array<{ method: PaymentMethod; amount: number }>) => {
    setIsProcessing(true);
    try {
      const payload = {
        items: cartItems.map((item) => ({
          variant_id: item.variantId,
          qty: item.qty,
          price: item.price,
        })),
        payments,
        discount: 0,
        tax: 0,
        shipping: 0,
      };

      if (!navigator.onLine) {
        saveSaleOffline(payload);
        toast({ title: "Venta guardada offline", description: "Se sincronizará cuando vuelva el internet." });
      } else {
        await api.sales.create(payload);
        toast({ title: "Venta completada", description: `Total: ${formatCurrency(cartTotal)}` });
      }

      clearCart();
      setPaymentOpen(false);
      setPaymentMode("simple");
      setMixedCash("");
      setMixedTransfer("");

      await queryClient.invalidateQueries({ queryKey: ["sales"] });
      await queryClient.invalidateQueries({ queryKey: ["reports"] });
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });

      focusScanner();
    } catch (error: unknown) {
      if (error instanceof ApiRequestError && error.status === 0) {
        const payload = {
          items: cartItems.map((item) => ({ variant_id: item.variantId, qty: item.qty, price: item.price })),
          payments,
          discount: 0,
          tax: 0,
          shipping: 0,
        };
        saveSaleOffline(payload);
        toast({ title: "Venta guardada offline", description: "Se sincronizará automáticamente.", variant: "warning" });
        clearCart();
        setPaymentOpen(false);
        focusScanner();
        return;
      }

      const message = error instanceof Error ? error.message : "No se pudo completar la venta";
      toast({ title: "Error en la venta", description: message, variant: "warning" });
    } finally {
      setIsProcessing(false);
    }
  };

  const startMixed = () => {
    setPaymentMode("mixed");
    setMixedCash(cartTotal.toFixed(2));
    setMixedTransfer("0");
  };

  const confirmMixed = async () => {
    const cash = Number(mixedCash);
    const transfer = Number(mixedTransfer);
    const payments: Array<{ method: PaymentMethod; amount: number }> = [];
    if (Number.isFinite(cash) && cash > 0) payments.push({ method: "efectivo", amount: cash });
    if (Number.isFinite(transfer) && transfer > 0) payments.push({ method: "transferencia", amount: transfer });

    const sum = payments.reduce((s, p) => s + p.amount, 0);
    if (payments.length === 0) {
      toast({ title: "Monto inválido", description: "Ingresa un monto para el pago.", variant: "warning" });
      return;
    }
    if (sum < cartTotal) {
      toast({
        title: "Pago insuficiente",
        description: `Faltan ${formatCurrency(cartTotal - sum)}`,
        variant: "warning",
      });
      return;
    }

    await createSale(payments);
  };

  const searchResults = useMemo(() => {
    const base = variants;
    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  }, [searchQuery, variants]);

  return (
    <div className="flex h-[calc(100vh-3rem)] gap-4">
      <div className="flex flex-1 flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-widest text-muted">POS</p>
            <h1 className="text-2xl font-semibold text-text">Punto de Venta</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Kbd>F2</Kbd> Buscar
              <Kbd>F4</Kbd> Pagar
              <Kbd>Esc</Kbd> Cerrar
              <Kbd>Ctrl+L</Kbd> Enfocar
            </div>
            <Badge variant="success" className="gap-1">
              <Barcode className="h-3 w-3" />
              Escáner listo
            </Badge>
          </div>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-4">
              <div className="relative flex-1">
                <Barcode className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
                <Input
                  ref={scannerRef}
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && scanInput.trim()) {
                      handleScan(scanInput.trim());
                    }
                  }}
                  onBlur={focusScanner}
                  placeholder="Escanea un SKU o escribe..."
                  className="pl-10 text-lg"
                  autoComplete="off"
                />
              </div>
              <Button variant="outline" onClick={() => setSearchOpen(true)} className="gap-2">
                <Search className="h-4 w-4" />
                Buscar Producto
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="flex-1 overflow-hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShoppingCart className="h-5 w-5 text-accent" />
              Consejos Rápidos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-xl bg-panel-2 px-4 py-3 text-sm">
                <CheckCircle className="h-4 w-4 text-success" />
                <span className="text-muted">Escanea un SKU para agregar productos</span>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-panel-2 px-4 py-3 text-sm">
                <CheckCircle className="h-4 w-4 text-success" />
                <span className="text-muted">Presiona Enter para confirmar el código</span>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-panel-2 px-4 py-3 text-sm">
                <CheckCircle className="h-4 w-4 text-success" />
                <span className="text-muted">F4 abre el pago cuando hay productos</span>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-panel-2 px-4 py-3 text-sm">
                <AlertCircle className="h-4 w-4 text-warning" />
                <span className="text-muted">
                  {inventoryQuery.data === null
                    ? "Stock no disponible (sin permiso). La API valida al cobrar."
                    : "Productos sin stock no se pueden agregar"}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex w-96 flex-col rounded-2xl border border-border bg-panel p-4">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text">
            <ShoppingCart className="h-5 w-5" />
            Carrito
            {itemCount > 0 ? (
              <Badge variant="outline" className="ml-2">
                {itemCount}
              </Badge>
            ) : null}
          </h2>
          {cartItems.length > 0 ? (
            <Button variant="ghost" size="sm" onClick={clearCart} className="text-danger hover:bg-danger-light">
              Vaciar
            </Button>
          ) : null}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto scrollbar-thin pr-1">
          {cartItems.length === 0 ? (
            <EmptyState
              title="Carrito vacío"
              description="Escanea un producto para agregarlo"
              icon={<ShoppingCart className="h-6 w-6" />}
              className="h-full"
            />
          ) : (
            cartItems.map((item) => (
              <CartRow
                key={item.id}
                item={item}
                maxStock={stockByVariantId.has(item.variantId) ? (stockByVariantId.get(item.variantId) ?? 0) : null}
                onQtyChange={setItemQty}
                onRemove={removeItem}
              />
            ))
          )}
        </div>

        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between text-sm text-muted">
            <span>Artículos</span>
            <span>{itemCount}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-lg font-semibold text-text">Total</span>
            <span className="text-2xl font-bold text-accent">{formatCurrency(cartTotal)}</span>
          </div>
          <Button
            className="w-full gap-2 text-lg"
            size="md"
            disabled={cartItems.length === 0}
            onClick={() => {
              setPaymentMode("simple");
              setPaymentOpen(true);
            }}
          >
            <CreditCard className="h-5 w-5" />
            Pagar — F4
          </Button>
        </div>
      </div>

      <Modal open={paymentOpen} onOpenChange={setPaymentOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Completar Pago</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <div className="text-center">
              <p className="text-sm text-muted">Total a pagar</p>
              <p className="mt-2 text-4xl font-bold text-accent">{formatCurrency(cartTotal)}</p>
              <p className="mt-1 text-sm text-muted">{itemCount} artículos</p>
            </div>

            {paymentMode === "mixed" ? (
              <div className="mt-6 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wide text-muted">Efectivo</label>
                    <Input value={mixedCash} onChange={(e) => setMixedCash(e.target.value)} inputMode="decimal" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wide text-muted">Transferencia</label>
                    <Input value={mixedTransfer} onChange={(e) => setMixedTransfer(e.target.value)} inputMode="decimal" />
                  </div>
                </div>
                <Button onClick={() => void confirmMixed()} disabled={isProcessing} className="h-12 w-full gap-3 text-lg">
                  {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wallet className="h-5 w-5" />}
                  Confirmar pago mixto
                </Button>
              </div>
            ) : (
              <div className="mt-6 grid gap-3">
                <Button
                  onClick={() => void createSale([{ method: "efectivo", amount: cartTotal }])}
                  disabled={isProcessing}
                  className="h-14 gap-3 text-lg"
                >
                  {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wallet className="h-5 w-5" />}
                  Efectivo
                </Button>
                <Button
                  onClick={() => void createSale([{ method: "transferencia", amount: cartTotal }])}
                  variant="outline"
                  disabled={isProcessing}
                  className="h-14 gap-3 text-lg"
                >
                  {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}
                  Transferencia
                </Button>
                <Button
                  onClick={() => void createSale([{ method: "tarjeta", amount: cartTotal }])}
                  variant="outline"
                  disabled={isProcessing}
                  className="h-14 gap-3 text-lg"
                >
                  {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}
                  Tarjeta
                </Button>
                <Button onClick={startMixed} variant="outline" disabled={isProcessing} className="h-14 gap-3 text-lg">
                  <Wallet className="h-5 w-5" />
                  Mixto
                </Button>
              </div>
            )}
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost" disabled={isProcessing}>
                Cancelar — Esc
              </Button>
            </ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal open={searchOpen} onOpenChange={setSearchOpen}>
        <ModalContent className="max-w-xl">
          <ModalHeader>
            <ModalTitle>Buscar Productos</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nombre o SKU..."
                className="pl-9"
                autoFocus
              />
            </div>

            {productsQuery.isLoading ? (
              <div className="py-8 text-center text-sm text-muted">Cargando productos...</div>
            ) : productsQuery.isError ? (
              <div className="py-8 text-center text-sm text-muted">No se pudieron cargar productos.</div>
            ) : searchResults.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted">Sin resultados.</div>
            ) : (
              <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
                {searchResults.map((product) => {
                  const existingQty = cartItems.find((i) => i.variantId === product.variantId)?.qty ?? 0;
                  const allowed = canAddVariant(product);
                  const canAdd = allowed.ok;

                  return (
                    <button
                      key={product.variantId}
                      className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition-colors ${
                        canAdd ? "bg-panel-2 hover:bg-accent/10" : "cursor-not-allowed bg-panel-2 opacity-50"
                      }`}
                      disabled={!canAdd}
                      onClick={() => {
                        if (!canAdd) return;
                        addItem({ variantId: product.variantId, name: product.name, sku: product.sku, price: product.price });
                        toast({ title: "Agregado", description: product.name });
                        setSearchOpen(false);
                        setSearchQuery("");
                        focusScanner();
                      }}
                    >
                      <div>
                        <p className="font-medium text-text">{product.name}</p>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-muted">{product.sku}</span>
                          {product.stock === null ? (
                            <Badge variant="outline" className="text-[10px]">
                              Stock desconocido
                            </Badge>
                          ) : product.stock <= 0 ? (
                            <Badge variant="warn" className="text-[10px]">
                              Sin stock
                            </Badge>
                          ) : product.stock <= 5 ? (
                            <Badge variant="outline" className="text-[10px]">
                              Bajo: {product.stock}
                            </Badge>
                          ) : (
                            <span className="text-success">En stock: {product.stock}</span>
                          )}

                          {product.stock !== null && existingQty > 0 ? (
                            <span className="text-muted">En carrito: {existingQty}</span>
                          ) : null}
                        </div>
                      </div>
                      <span className="font-semibold text-accent">{formatCurrency(product.price)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost">Cerrar — Esc</Button>
            </ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default PosPage;

