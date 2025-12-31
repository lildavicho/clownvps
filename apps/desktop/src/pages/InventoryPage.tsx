import { useState, useMemo } from "react";
import {
  Plus,
  Minus,
  Boxes,
  AlertCircle,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";

type Branch = {
  id: string;
  name: string;
};

type InventoryItem = {
  id: string;
  sku: string;
  name: string;
  branchId: string;
  qty: number;
  minQty: number;
};

type Movement = {
  id: string;
  sku: string;
  productName: string;
  type: "entrada" | "salida" | "ajuste";
  qty: number;
  date: string;
  note: string;
};

const BRANCHES: Branch[] = [
  { id: "b1", name: "Tienda Principal" },
  { id: "b2", name: "Centro Comercial" },
  { id: "b3", name: "Quiosco Mall" },
];

const INITIAL_INVENTORY: InventoryItem[] = [
  { id: "i1", sku: "CV-100", name: "Spaceman 18K Watermelon", branchId: "b1", qty: 45, minQty: 10 },
  { id: "i2", sku: "CV-220", name: "Elf Bar BC5000 Mint", branchId: "b1", qty: 4, minQty: 20 },
  { id: "i3", sku: "CV-410", name: "Lost Mary MO5000", branchId: "b1", qty: 0, minQty: 5 },
  { id: "i4", sku: "CV-310", name: "Fummo King Grape Ice", branchId: "b1", qty: 28, minQty: 15 },
  { id: "i5", sku: "CV-100", name: "Spaceman 18K Watermelon", branchId: "b2", qty: 12, minQty: 10 },
  { id: "i6", sku: "CV-220", name: "Elf Bar BC5000 Mint", branchId: "b2", qty: 67, minQty: 20 },
];

const INITIAL_MOVEMENTS: Movement[] = [
  { id: "m1", sku: "CV-100", productName: "Spaceman 18K", type: "entrada", qty: 20, date: "2024-12-29 14:32", note: "Nueva remesa" },
  { id: "m2", sku: "CV-220", productName: "Elf Bar BC5000", type: "salida", qty: -5, date: "2024-12-28 09:15", note: "Venta #SO-1024" },
  { id: "m3", sku: "CV-410", productName: "Lost Mary MO5000", type: "ajuste", qty: -2, date: "2024-12-27 16:45", note: "Productos dañados" },
  { id: "m4", sku: "CV-310", productName: "Fummo King", type: "entrada", qty: 50, date: "2024-12-26 11:00", note: "Reposición" },
];

const getStockStatus = (qty: number, minQty: number): { label: string; variant: "success" | "warning" | "danger" } => {
  if (qty === 0) return { label: "Agotado", variant: "danger" };
  if (qty <= minQty) return { label: "Bajo", variant: "warning" };
  return { label: "OK", variant: "success" };
};

export const InventoryPage = () => {
  const defaultBranchId = BRANCHES[0]?.id ?? "";
  const [selectedBranch, setSelectedBranch] = useState(defaultBranchId);
  const [inventory, setInventory] = useState(INITIAL_INVENTORY);
  const [movements, setMovements] = useState(INITIAL_MOVEMENTS);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [adjustType, setAdjustType] = useState<"entrada" | "salida" | "ajuste">("entrada");
  const [adjustQty, setAdjustQty] = useState<number>(0);
  const [adjustNote, setAdjustNote] = useState("");
  const { toast } = useToast();

  const branchInventory = useMemo(
    () => inventory.filter((item) => item.branchId === selectedBranch),
    [selectedBranch, inventory]
  );

  const branchName = BRANCHES.find((b) => b.id === selectedBranch)?.name ?? "Desconocida";

  const stats = useMemo(() => ({
    total: branchInventory.length,
    lowStock: branchInventory.filter((i) => i.qty > 0 && i.qty <= i.minQty).length,
    outOfStock: branchInventory.filter((i) => i.qty === 0).length,
  }), [branchInventory]);

  const openAdjustModal = (item?: InventoryItem) => {
    if (item) {
      setSelectedItem(item);
    } else {
      setSelectedItem(null);
    }
    setAdjustType("entrada");
    setAdjustQty(1);
    setAdjustNote("");
    setIsAdjustOpen(true);
  };

  const handleAdjust = () => {
    if (!selectedItem || adjustQty <= 0) return;

    const qtyChange = adjustType === "salida" ? -adjustQty : adjustQty;
    const newQty = Math.max(0, selectedItem.qty + qtyChange);

    // Update inventory
    setInventory((prev) =>
      prev.map((item) =>
        item.id === selectedItem.id ? { ...item, qty: newQty } : item
      )
    );

    // Add movement record
    const newMovement: Movement = {
      id: crypto.randomUUID(),
      sku: selectedItem.sku,
      productName: selectedItem.name,
      type: adjustType,
      qty: qtyChange,
      date: new Date().toISOString().slice(0, 16).replace("T", " "),
      note: adjustNote || `Ajuste manual`,
    };
    setMovements((prev) => [newMovement, ...prev]);

    toast({
      title: "Stock actualizado",
      description: `${selectedItem.name}: ${selectedItem.qty} → ${newQty}`,
    });

    setIsAdjustOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted">Inventario</p>
          <h1 className="text-2xl font-semibold text-text">Control de Stock</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Select value={selectedBranch} onValueChange={setSelectedBranch}>
            <SelectTrigger className="w-48" aria-label="Seleccionar sucursal">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BRANCHES.map((branch) => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => openAdjustModal()} className="gap-2">
            <Plus className="h-4 w-4" />
            Ajustar Stock
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Total SKUs</CardDescription>
            <CardTitle className="flex items-center gap-2">
              <Boxes className="h-5 w-5 text-accent" />
              {stats.total}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="cursor-pointer hover:border-warning/50">
          <CardHeader>
            <CardDescription>Stock Bajo</CardDescription>
            <CardTitle className="flex items-center gap-2 text-warning">
              <AlertCircle className="h-5 w-5" />
              {stats.lowStock}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="cursor-pointer hover:border-danger/50">
          <CardHeader>
            <CardDescription>Agotado</CardDescription>
            <CardTitle className="flex items-center gap-2 text-danger">
              <AlertCircle className="h-5 w-5" />
              {stats.outOfStock}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Inventory Table */}
      <Card>
        <CardHeader>
          <CardTitle>Inventario de {branchName}</CardTitle>
          <CardDescription>Stock por producto</CardDescription>
        </CardHeader>
        <CardContent>
          {branchInventory.length === 0 ? (
            <EmptyState
              title="Sin inventario"
              description="Agrega productos a esta sucursal"
              icon={<Boxes className="h-6 w-6" />}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>SKU</TableHead>
                    <TableHead>Producto</TableHead>
                    <TableHead className="text-center">Cantidad</TableHead>
                    <TableHead className="text-center">Mínimo</TableHead>
                    <TableHead className="text-center">Estado</TableHead>
                    <TableHead className="text-center">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {branchInventory.map((item) => {
                    const status = getStockStatus(item.qty, item.minQty);
                    return (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono font-semibold">{item.sku}</TableCell>
                        <TableCell>{item.name}</TableCell>
                        <TableCell className="text-center">
                          <span className={item.qty === 0 ? "font-semibold text-danger" : ""}>
                            {item.qty}
                          </span>
                        </TableCell>
                        <TableCell className="text-center text-muted">{item.minQty}</TableCell>
                        <TableCell className="text-center">
                          <Chip variant={status.variant}>{status.label}</Chip>
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openAdjustModal(item)}
                            aria-label={`Ajustar stock de ${item.name}`}
                          >
                            Ajustar
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Movement History */}
      <Card>
        <CardHeader>
          <CardTitle>Movimientos Recientes</CardTitle>
          <CardDescription>Cambios de stock en todas las sucursales</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead className="text-center">Tipo</TableHead>
                  <TableHead className="text-center">Cantidad</TableHead>
                  <TableHead>Nota</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.slice(0, 10).map((mov) => (
                  <TableRow key={mov.id}>
                    <TableCell className="text-muted whitespace-nowrap">{mov.date}</TableCell>
                    <TableCell className="font-mono font-semibold">{mov.sku}</TableCell>
                    <TableCell>{mov.productName}</TableCell>
                    <TableCell className="text-center">
                      <Badge
                        variant={
                          mov.type === "entrada" ? "success" : mov.type === "salida" ? "warn" : "outline"
                        }
                      >
                        {mov.type.toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell className={`text-center font-semibold ${mov.qty > 0 ? "text-success" : "text-danger"}`}>
                      {mov.qty > 0 ? `+${mov.qty}` : mov.qty}
                    </TableCell>
                    <TableCell className="text-muted">{mov.note}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Adjust Stock Modal */}
      <Modal open={isAdjustOpen} onOpenChange={setIsAdjustOpen}>
        <ModalContent className="w-full max-w-md mx-auto">
          <ModalHeader>
            <ModalTitle>Ajustar Stock</ModalTitle>
          </ModalHeader>
          <ModalBody className="space-y-4">
            {/* Product selector */}
            <div className="space-y-2">
              <label htmlFor="adjust-product" className="text-xs font-semibold uppercase tracking-wider text-muted">
                Producto *
              </label>
              <Select
                value={selectedItem?.id ?? ""}
                onValueChange={(id) => {
                  const item = inventory.find((i) => i.id === id);
                  if (item) setSelectedItem(item);
                }}
              >
                <SelectTrigger id="adjust-product">
                  <SelectValue placeholder="Seleccionar producto" />
                </SelectTrigger>
                <SelectContent>
                  {branchInventory.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.sku} — {item.name} (Stock: {item.qty})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Adjustment type */}
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Tipo de Movimiento *
              </span>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant={adjustType === "entrada" ? "default" : "outline"}
                  onClick={() => setAdjustType("entrada")}
                  className="gap-1"
                >
                  <Plus className="h-4 w-4" />
                  Entrada
                </Button>
                <Button
                  type="button"
                  variant={adjustType === "salida" ? "default" : "outline"}
                  onClick={() => setAdjustType("salida")}
                  className="gap-1"
                >
                  <Minus className="h-4 w-4" />
                  Salida
                </Button>
                <Button
                  type="button"
                  variant={adjustType === "ajuste" ? "default" : "outline"}
                  onClick={() => setAdjustType("ajuste")}
                >
                  Ajuste
                </Button>
              </div>
            </div>

            {/* Quantity */}
            <div className="space-y-2">
              <label htmlFor="adjust-qty" className="text-xs font-semibold uppercase tracking-wider text-muted">
                Cantidad *
              </label>
              <Input
                id="adjust-qty"
                type="number"
                min={1}
                value={adjustQty || ""}
                onChange={(e) => setAdjustQty(parseInt(e.target.value) || 0)}
                placeholder="Ej: 10"
              />
            </div>

            {/* Note */}
            <div className="space-y-2">
              <label htmlFor="adjust-note" className="text-xs font-semibold uppercase tracking-wider text-muted">
                Nota (opcional)
              </label>
              <Input
                id="adjust-note"
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="Ej: Nueva remesa, producto dañado..."
              />
            </div>

            {/* Preview */}
            {selectedItem && adjustQty > 0 && (
              <div className="rounded-xl bg-panel-2 p-4 text-center">
                <p className="text-sm text-muted">Vista previa</p>
                <p className="mt-1 text-lg font-semibold text-text">
                  {selectedItem.qty} →{" "}
                  <span className={adjustType === "salida" ? "text-danger" : "text-success"}>
                    {Math.max(0, selectedItem.qty + (adjustType === "salida" ? -adjustQty : adjustQty))}
                  </span>
                </p>
              </div>
            )}
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost">Cancelar</Button>
            </ModalClose>
            <Button onClick={handleAdjust} disabled={!selectedItem || adjustQty <= 0}>
              Confirmar Ajuste
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};
