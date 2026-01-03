import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { AlertCircle, Boxes } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal, ModalBody, ModalClose, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { api, type Branch, type InventoryItem, type InventoryMovement } from "@/lib/api";
import { getSessionContext } from "@/sync/session";

const DEFAULT_MIN_STOCK = 10;

const getStockStatus = (qty: number, minQty: number): { label: string; variant: "success" | "warning" | "danger" } => {
  if (qty === 0) return { label: "Agotado", variant: "danger" };
  if (qty <= minQty) return { label: "Bajo", variant: "warning" };
  return { label: "OK", variant: "success" };
};

function normalizeNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export const InventoryPage = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const session = useMemo(() => getSessionContext(), []);
  const [selectedBranch, setSelectedBranch] = useState<string>(session.branchId ?? "");
  const [isAdjustOpen, setIsAdjustOpen] = useState<boolean>(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [adjustType, setAdjustType] = useState<"add" | "subtract" | "set">("add");
  const [adjustQty, setAdjustQty] = useState<number>(1);
  const [adjustNote, setAdjustNote] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: async (): Promise<Branch[]> => {
      const response = await api.branches.list();
      return response.data ?? [];
    },
    refetchOnWindowFocus: false,
  });

  const branches = branchesQuery.data ?? [];

  useEffect(() => {
    if (selectedBranch) return;
    if (branches.length === 0) return;
    setSelectedBranch(branches[0]!.id);
  }, [branches, selectedBranch]);

  const inventoryQuery = useQuery({
    queryKey: ["inventory", selectedBranch],
    queryFn: async (): Promise<InventoryItem[]> => {
      const response = await api.inventory.getAll({ branch_id: selectedBranch || undefined });
      return response.data ?? [];
    },
    refetchOnWindowFocus: false,
  });

  const movementsQuery = useQuery({
    queryKey: ["inventory-movements", selectedBranch],
    queryFn: async (): Promise<InventoryMovement[]> => {
      const response = await api.inventoryMovements.list({ branch_id: selectedBranch || undefined, limit: 25 });
      return response.data ?? [];
    },
    refetchOnWindowFocus: false,
  });

  const branchName = useMemo(() => {
    return branches.find((b) => b.id === selectedBranch)?.name ?? "Sucursal";
  }, [branches, selectedBranch]);

  const items = inventoryQuery.data ?? [];

  const stats = useMemo(
    () => ({
      total: items.length,
      lowStock: items.filter((i) => normalizeNumber(i.stock) > 0 && normalizeNumber(i.stock) <= DEFAULT_MIN_STOCK).length,
      outOfStock: items.filter((i) => normalizeNumber(i.stock) === 0).length,
    }),
    [items]
  );

  const openAdjustModal = (item?: InventoryItem) => {
    setSelectedItem(item ?? null);
    setAdjustType("add");
    setAdjustQty(1);
    setAdjustNote("");
    setIsAdjustOpen(true);
  };

  const handleAdjust = async () => {
    if (!selectedItem) return;
    if (!Number.isFinite(adjustQty) || adjustQty <= 0) return;

    setIsSaving(true);
    try {
      await api.inventory.updateStock(
        selectedItem.variant_id,
        {
          quantity: adjustQty,
          type: adjustType,
          ...(adjustNote.trim() ? { reason: adjustNote.trim() } : {}),
        },
        { branchId: selectedBranch || undefined }
      );
      toast({ title: "Stock actualizado", description: "Cambios guardados en el servidor." });
      setIsAdjustOpen(false);
      setSelectedItem(null);
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      await queryClient.invalidateQueries({ queryKey: ["inventory-movements"] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "No se pudo actualizar stock", description: message, variant: "warning" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text">Inventario</h1>
          <p className="text-sm text-muted">Stock por producto</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={selectedBranch} onValueChange={setSelectedBranch} disabled={branchesQuery.isLoading || branches.length <= 1}>
            <SelectTrigger className="w-60" aria-label="Seleccionar sucursal">
              <SelectValue placeholder="Seleccionar sucursal" />
            </SelectTrigger>
            <SelectContent>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => void inventoryQuery.refetch()} disabled={inventoryQuery.isFetching}>
            Actualizar
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <Boxes className="h-4 w-4" />
              Total SKUs
            </CardDescription>
            <CardTitle>{stats.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-warning" />
              Stock Bajo
            </CardDescription>
            <CardTitle>{stats.lowStock}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-danger" />
              Agotado
            </CardDescription>
            <CardTitle>{stats.outOfStock}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Inventario de {branchName}</CardTitle>
          <CardDescription>Stock actualizado desde el backend.</CardDescription>
        </CardHeader>
        <CardContent>
          {inventoryQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando…</div>
          ) : inventoryQuery.isError ? (
            <EmptyState
              title="No se pudo cargar inventario"
              description={inventoryQuery.error instanceof Error ? inventoryQuery.error.message : "Error desconocido"}
              action={
                <Button variant="outline" onClick={() => void inventoryQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="Sin inventario"
              description="Aún no hay productos o stock para esta sucursal."
              icon={<Boxes className="h-6 w-6" />}
              action={
                <Button variant="outline" onClick={() => openAdjustModal()}>
                  Ajustar stock
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/60">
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
                  {items.map((item) => {
                    const qty = normalizeNumber(item.stock);
                    const status = getStockStatus(qty, DEFAULT_MIN_STOCK);
                    return (
                      <TableRow key={item.variant_id}>
                        <TableCell className="font-mono font-semibold">{item.variant_sku ?? "—"}</TableCell>
                        <TableCell>{item.product_name}</TableCell>
                        <TableCell className="text-center">
                          <span className={qty === 0 ? "font-semibold text-danger" : ""}>{qty}</span>
                        </TableCell>
                        <TableCell className="text-center text-muted">{DEFAULT_MIN_STOCK}</TableCell>
                        <TableCell className="text-center">
                          <Chip variant={status.variant}>{status.label}</Chip>
                        </TableCell>
                        <TableCell className="text-center">
                          <Button variant="outline" size="sm" onClick={() => openAdjustModal(item)}>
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

      <Card>
        <CardHeader>
          <CardTitle>Movimientos Recientes</CardTitle>
          <CardDescription>Últimos cambios de stock</CardDescription>
        </CardHeader>
        <CardContent>
          {movementsQuery.isLoading ? (
            <div className="py-6 text-center text-sm text-muted">Cargando…</div>
          ) : movementsQuery.isError ? (
            <div className="py-6 text-center text-sm text-muted">No se pudieron cargar movimientos.</div>
          ) : (movementsQuery.data?.length ?? 0) === 0 ? (
            <div className="py-6 text-center text-sm text-muted">Sin movimientos.</div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Producto</TableHead>
                    <TableHead className="text-center">Tipo</TableHead>
                    <TableHead className="text-center">Cantidad</TableHead>
                    <TableHead>Ref</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(movementsQuery.data ?? []).slice(0, 10).map((mov) => (
                    <TableRow key={mov.id}>
                      <TableCell className="text-muted whitespace-nowrap">
                        {new Date(mov.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="font-mono font-semibold">{mov.variant_sku ?? "—"}</TableCell>
                      <TableCell>{mov.product_name}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline">{mov.type}</Badge>
                      </TableCell>
                      <TableCell className="text-center font-semibold">{normalizeNumber(mov.qty)}</TableCell>
                      <TableCell className="text-muted">{mov.ref_type ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={isAdjustOpen} onOpenChange={setIsAdjustOpen}>
        <ModalContent className="w-full max-w-md mx-auto">
          <ModalHeader>
            <ModalTitle>Ajustar Stock</ModalTitle>
          </ModalHeader>
          <ModalBody className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="adjust-product" className="text-xs font-semibold uppercase tracking-wider text-muted">
                Producto *
              </label>
              <Select
                value={selectedItem?.variant_id ?? ""}
                onValueChange={(id) => {
                  const item = items.find((i) => i.variant_id === id);
                  if (item) setSelectedItem(item);
                }}
                disabled={items.length === 0}
              >
                <SelectTrigger id="adjust-product" aria-label="Seleccionar producto">
                  <SelectValue placeholder={items.length === 0 ? "Sin productos" : "Seleccionar producto"} />
                </SelectTrigger>
                <SelectContent>
                  {items.map((i) => (
                    <SelectItem key={i.variant_id} value={i.variant_id}>
                      {(i.variant_sku ?? "—") + " - " + i.product_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted">Tipo</label>
                <Select value={adjustType} onValueChange={(v) => setAdjustType(v as typeof adjustType)}>
                  <SelectTrigger aria-label="Tipo de ajuste">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="add">Entrada (+)</SelectItem>
                    <SelectItem value="subtract">Salida (-)</SelectItem>
                    <SelectItem value="set">Ajuste (set)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted">Cantidad</label>
                <Input
                  type="number"
                  min={1}
                  value={String(adjustQty)}
                  onChange={(e) => setAdjustQty(Math.max(1, Number(e.target.value)))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted">Nota</label>
              <Input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="Motivo (opcional)" />
            </div>
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost" disabled={isSaving}>
                Cancelar
              </Button>
            </ModalClose>
            <Button onClick={() => void handleAdjust()} disabled={!selectedItem || isSaving || items.length === 0}>
              Guardar
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default InventoryPage;
