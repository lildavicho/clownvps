import { useRef, useEffect, useMemo, useCallback, memo, useState } from "react";
import {
  ShoppingCart,
  Search,
  Barcode,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  Wallet,
  CheckCircle,
  AlertCircle,
  X,
  Loader2,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalTitle,
  ModalBody,
  ModalFooter,
  ModalClose,
} from "@/components/ui/modal";
import { useScannerBuffer } from "@/hooks/useScannerBuffer";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { usePosStore, CartItem } from "@/store/posStore";
import { useToast } from "@/components/ui/toast";
import { formatCurrency } from "@/lib/export";
import { salesRepo } from "@/db";
import { getSessionContext } from "@/sync/session";

const CartRow = memo(({ item, maxStock, onQtyChange, onRemove }: {
  item: CartItem;
  maxStock: number;
  onQtyChange: (id: string, qty: number) => void;
  onRemove: (id: string) => void;
}) => {
  const atMax = item.qty >= maxStock;

  return (
    <div className="flex items-center justify-between rounded-xl bg-panel-2 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-text">{item.name}</p>
        <p className="flex items-center gap-2 text-xs text-muted">
          <span>{item.sku}</span>
          {atMax && <Badge variant="warn" className="text-[10px]">Máx</Badge>}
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
            onClick={() => onQtyChange(item.id, Math.min(maxStock, item.qty + 1))}
            disabled={atMax}
          >
            <Plus className="h-3 w-3" />
          </Button>
        </div>
        <span className="w-20 text-right text-sm font-semibold text-accent">
          {formatCurrency(item.price * item.qty)}
        </span>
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
});

CartRow.displayName = "CartRow";

type Product = {
  variantId: string;
  name: string;
  sku: string;
  barcode: string;
  price: number;
  stock: number;
};

const MOCK_PRODUCTS: Product[] = [
  { variantId: "v1", name: "Spaceman 18K Watermelon", sku: "CV-100", barcode: "1234567890123", price: 28.00, stock: 45 },
  { variantId: "v2", name: "Elf Bar BC5000 Mint", sku: "CV-220", barcode: "1234567890124", price: 22.00, stock: 4 },
  { variantId: "v3", name: "Lost Mary MO5000 Mango", sku: "CV-410", barcode: "1234567890125", price: 25.00, stock: 0 },
  { variantId: "v4", name: "Fummo King Grape Ice", sku: "CV-310", barcode: "1234567890126", price: 30.00, stock: 28 },
  { variantId: "v5", name: "RAZ TN9000 Blue Razz", sku: "CV-500", barcode: "1234567890127", price: 26.00, stock: 32 },
  { variantId: "v6", name: "Geek Bar Pulse Strawberry", sku: "CV-600", barcode: "1234567890128", price: 24.00, stock: 67 },
];

export const PosPage = () => {
  const scannerRef = useRef<HTMLInputElement>(null);
  const [scanInput, setScanInput] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();

  const cartItems = usePosStore((s) => s.cartItems);
  const addItem = usePosStore((s) => s.addItem);
  const setItemQty = usePosStore((s) => s.setItemQty);
  const removeItem = usePosStore((s) => s.removeItem);
  const clearCart = usePosStore((s) => s.clearCart);

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cartItems]
  );

  const itemCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty, 0),
    [cartItems]
  );

  const stockMap = useMemo(() => {
    const map = new Map<string, number>();
    MOCK_PRODUCTS.forEach((p) => map.set(p.variantId, p.stock));
    return map;
  }, []);

  const focusScanner = useCallback(() => {
    setTimeout(() => scannerRef.current?.focus(), 50);
  }, []);

  const handleScan = useCallback((code: string) => {
    const product = MOCK_PRODUCTS.find(
      (p) => p.barcode === code || p.sku.toLowerCase() === code.toLowerCase()
    );

    if (!product) {
      toast({
        title: "Producto no encontrado",
        description: `Código: ${code}. ¿Deseas crearlo?`,
        variant: "warning"
      });
      setScanInput("");
      return;
    }

    if (product.stock === 0) {
      toast({
        title: "Sin stock",
        description: `${product.name} no está disponible`,
        variant: "warning"
      });
      setScanInput("");
      return;
    }

    // Check if adding would exceed stock
    const existingItem = cartItems.find((i) => i.variantId === product.variantId);
    const currentQty = existingItem?.qty ?? 0;
    if (currentQty >= product.stock) {
      toast({
        title: "Cantidad máxima alcanzada",
        description: `Solo hay ${product.stock} disponibles`,
        variant: "warning"
      });
      setScanInput("");
      return;
    }

    addItem(product);
    toast({ title: "Agregado", description: product.name });
    setScanInput("");
  }, [addItem, toast, cartItems]);

  useScannerBuffer(handleScan, { minLength: 3, timeoutMs: 120 });

  useKeyboardShortcuts([
    { key: "F2", handler: () => setSearchOpen(true) },
    { key: "F4", handler: () => cartItems.length > 0 && setPaymentOpen(true) },
    { key: "Escape", handler: () => { setPaymentOpen(false); setSearchOpen(false); focusScanner(); } },
    { key: "l", ctrl: true, handler: () => { focusScanner(); }, preventDefault: true },
  ]);

  useEffect(() => {
    focusScanner();
  }, [focusScanner]);

  const handlePayment = async (method: string) => {
    setIsProcessing(true);
    try {
      const session = getSessionContext();
      const branchId = session.branchId ?? "local-branch";
      const tenantId = session.tenantId ?? "local-tenant";
      await salesRepo.createSale({
        tenantId,
        branchId,
        subtotal: cartTotal,
        discount: 0,
        tax: 0,
        total: cartTotal,
        status: "paid",
        items: cartItems.map((item) => ({
          variantId: item.variantId,
          qty: item.qty,
          price: item.price,
          lineTotal: item.price * item.qty,
        })),
        payments: [
          {
            method: method.toLowerCase(),
            amount: cartTotal,
          },
        ],
      });
      toast({ title: "Venta completada", description: `Pago ${method}: ${formatCurrency(cartTotal)}` });
      clearCart();
      setPaymentOpen(false);
      focusScanner();
    } catch (error) {
      toast({
        title: "Error en la venta",
        description: error instanceof Error ? error.message : "No se pudo guardar la venta",
        variant: "warning",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return MOCK_PRODUCTS;
    const q = searchQuery.toLowerCase();
    return MOCK_PRODUCTS.filter(
      (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  return (
    <div className="flex h-[calc(100vh-3rem)] gap-4">
      {/* Main Area */}
      <div className="flex flex-1 flex-col gap-4">
        {/* Header */}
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

        {/* Scanner Input */}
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
                  placeholder="Escanea código de barras o escribe SKU..."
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

        {/* Shortcut Help */}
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
                <span className="text-muted">Escanea código de barras para agregar productos</span>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-panel-2 px-4 py-3 text-sm">
                <CheckCircle className="h-4 w-4 text-success" />
                <span className="text-muted">Presiona Enter para confirmar código</span>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-panel-2 px-4 py-3 text-sm">
                <CheckCircle className="h-4 w-4 text-success" />
                <span className="text-muted">F4 abre el pago cuando hay productos</span>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-panel-2 px-4 py-3 text-sm">
                <AlertCircle className="h-4 w-4 text-warning" />
                <span className="text-muted">Productos sin stock no se pueden agregar</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Cart Panel */}
      <div className="flex w-96 flex-col rounded-2xl border border-border bg-panel p-4">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text">
            <ShoppingCart className="h-5 w-5" />
            Carrito
            {itemCount > 0 && (
              <Badge variant="outline" className="ml-2">{itemCount}</Badge>
            )}
          </h2>
          {cartItems.length > 0 && (
            <Button variant="ghost" size="sm" onClick={clearCart} className="text-danger hover:bg-danger-light">
              Vaciar
            </Button>
          )}
        </div>

        {/* Cart Items */}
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
                maxStock={stockMap.get(item.variantId) ?? 999}
                onQtyChange={setItemQty}
                onRemove={removeItem}
              />
            ))
          )}
        </div>

        {/* Totals */}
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
            onClick={() => setPaymentOpen(true)}
          >
            <CreditCard className="h-5 w-5" />
            Pagar — F4
          </Button>
        </div>
      </div>

      {/* Payment Modal */}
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
            <div className="mt-6 grid gap-3">
              <Button
                onClick={() => handlePayment("Efectivo")}
                disabled={isProcessing}
                className="h-14 gap-3 text-lg"
              >
                {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Banknote className="h-5 w-5" />}
                Efectivo
              </Button>
              <Button
                onClick={() => handlePayment("Transferencia")}
                variant="outline"
                disabled={isProcessing}
                className="h-14 gap-3 text-lg"
              >
                {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}
                Transferencia
              </Button>
              <Button
                onClick={() => handlePayment("Mixto")}
                variant="outline"
                disabled={isProcessing}
                className="h-14 gap-3 text-lg"
              >
                {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wallet className="h-5 w-5" />}
                Mixto
              </Button>
            </div>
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

      {/* Search Modal */}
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
            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {searchResults.map((product) => {
                const existingQty = cartItems.find((i) => i.id === product.variantId)?.qty ?? 0;
                const canAdd = product.stock > 0 && existingQty < product.stock;

                return (
                  <button
                    key={product.variantId}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition-colors ${canAdd
                      ? "bg-panel-2 hover:bg-accent/10"
                      : "cursor-not-allowed bg-panel-2 opacity-50"
                      }`}
                    disabled={!canAdd}
                    onClick={() => {
                      if (!canAdd) return;
                      addItem(product);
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
                        {product.stock === 0 ? (
                          <Badge variant="warn" className="text-[10px]">Sin stock</Badge>
                        ) : product.stock <= 5 ? (
                          <Badge variant="outline" className="text-[10px]">Bajo: {product.stock}</Badge>
                        ) : (
                          <span className="text-success">En stock: {product.stock}</span>
                        )}
                      </div>
                    </div>
                    <span className="font-semibold text-accent">{formatCurrency(product.price)}</span>
                  </button>
                );
              })}
            </div>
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
