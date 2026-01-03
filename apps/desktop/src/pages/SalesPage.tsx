import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Banknote, CreditCard, DollarSign, Eye, Printer, Receipt, Wallet } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DateRangePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal, ModalBody, ModalClose, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { api, type Sale, type SalesReport } from "@/lib/api";
import { formatCurrency } from "@/lib/export";

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function formatDate(iso: string): string {
  return iso.slice(0, 10);
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

type PaymentBadge = { label: string; variant: "success" | "info" | "warn" | "outline" };

function paymentBadgeFromPayments(payments?: Array<{ method: string; amount: number }>): PaymentBadge {
  const methods = new Set((payments ?? []).map((p) => p.method));
  if (methods.size === 0) return { label: "—", variant: "outline" };
  if (methods.size > 1) return { label: "Mixto", variant: "warn" };
  const single = Array.from(methods)[0] ?? "—";
  if (single === "efectivo") return { label: "Efectivo", variant: "success" };
  if (single === "transferencia") return { label: "Transferencia", variant: "info" };
  return { label: single, variant: "outline" };
}

export const SalesPage = () => {
  const { toast } = useToast();

  const [startDate, setStartDate] = useState<string>(() => isoDateDaysAgo(30));
  const [endDate, setEndDate] = useState<string>(() => isoDateDaysAgo(0));
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

  const reportQuery = useQuery({
    queryKey: ["sales-report", startDate, endDate],
    queryFn: async (): Promise<SalesReport | null> => {
      const response = await api.reports.sales({ from: startDate, to: endDate });
      return response.data ?? null;
    },
    enabled: Boolean(startDate && endDate),
    refetchOnWindowFocus: false,
  });

  const salesQuery = useQuery({
    queryKey: ["sales", startDate, endDate],
    queryFn: async (): Promise<Sale[]> => {
      const response = await api.sales.getAll({ page: 1, limit: 50, status: "paid", from: startDate, to: endDate });
      return response.data ?? [];
    },
    enabled: Boolean(startDate && endDate),
    refetchOnWindowFocus: false,
  });

  const selectedSaleQuery = useQuery({
    queryKey: ["sale", selectedSaleId],
    queryFn: async (): Promise<Sale | null> => {
      if (!selectedSaleId) return null;
      const response = await api.sales.getById(selectedSaleId);
      return response.data ?? null;
    },
    enabled: Boolean(selectedSaleId),
    refetchOnWindowFocus: false,
  });

  const totals = useMemo(() => {
    const report = reportQuery.data;
    const byMethod = report?.sales_by_method ?? [];
    const cash = byMethod.find((m) => m.method === "efectivo")?.total ?? 0;
    const transfer = byMethod.find((m) => m.method === "transferencia")?.total ?? 0;

    return {
      sales: report?.total_sales ?? 0,
      revenue: report?.total_revenue ?? 0,
      cash,
      transfer,
      avgTicket: report?.avg_ticket ?? 0,
    };
  }, [reportQuery.data]);

  const selectedSale = selectedSaleQuery.data ?? null;
  const selectedBadge = paymentBadgeFromPayments(selectedSale?.payments);

  const handleReprint = (saleId: string) => {
    toast({
      title: "Reimprimir recibo",
      description: `Recibo ${saleId} enviado a impresora (pendiente de integración).`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted">Ventas</p>
          <h1 className="text-2xl font-semibold text-text">Historial de Ventas</h1>
        </div>
        <DateRangePicker startDate={startDate} endDate={endDate} onStartChange={setStartDate} onEndChange={setEndDate} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <Receipt className="h-4 w-4" />
              Total Ventas
            </CardDescription>
            <CardTitle>{totals.sales}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Ingresos Totales
            </CardDescription>
            <CardTitle className="text-accent">{formatCurrency(totals.revenue)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <Banknote className="h-4 w-4" />
              En Efectivo
            </CardDescription>
            <CardTitle className="text-success">{formatCurrency(totals.cash)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              En Transferencia
            </CardDescription>
            <CardTitle className="text-info">{formatCurrency(totals.transfer)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <Wallet className="h-4 w-4" />
              Ticket Promedio
            </CardDescription>
            <CardTitle>{formatCurrency(totals.avgTicket)}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Transacciones</CardTitle>
          <CardDescription>Ventas completadas en el rango seleccionado.</CardDescription>
        </CardHeader>
        <CardContent>
          {salesQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando…</div>
          ) : salesQuery.isError ? (
            <EmptyState
              title="No se pudieron cargar ventas"
              description={salesQuery.error instanceof Error ? salesQuery.error.message : "Error desconocido"}
              action={
                <Button variant="outline" onClick={() => void salesQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : (salesQuery.data?.length ?? 0) === 0 ? (
            <EmptyState title="Sin ventas" description="Aún no hay ventas registradas." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Orden</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Hora</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(salesQuery.data ?? []).map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell className="font-mono font-semibold">{sale.id}</TableCell>
                      <TableCell className="text-muted">{formatDate(sale.created_at)}</TableCell>
                      <TableCell className="text-muted">{formatTime(sale.created_at)}</TableCell>
                      <TableCell className="font-semibold text-accent">{formatCurrency(Number(sale.total ?? 0))}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{sale.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedSaleId(sale.id)}
                            className="h-8 w-8 p-0"
                            aria-label={`Ver detalles de ${sale.id}`}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleReprint(sale.id)}
                            className="h-8 w-8 p-0"
                            aria-label={`Reimprimir ${sale.id}`}
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={Boolean(selectedSaleId)} onOpenChange={(open) => !open && setSelectedSaleId(null)}>
        <ModalContent className="w-full max-w-lg mx-auto">
          <ModalHeader>
            <ModalTitle>Detalle de venta {selectedSaleId}</ModalTitle>
          </ModalHeader>
          <ModalBody className="space-y-4">
            {selectedSaleQuery.isLoading ? (
              <div className="py-6 text-center text-sm text-muted">Cargando…</div>
            ) : selectedSaleQuery.isError ? (
              <div className="py-6 text-center text-sm text-muted">No se pudo cargar el detalle.</div>
            ) : !selectedSale ? (
              <div className="py-6 text-center text-sm text-muted">Sin datos.</div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4 rounded-xl bg-panel-2 p-4">
                  <div>
                    <p className="text-xs text-muted">Fecha</p>
                    <p className="font-medium text-text">{formatDate(selectedSale.created_at)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Hora</p>
                    <p className="font-medium text-text">{formatTime(selectedSale.created_at)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Método de pago</p>
                    <Badge variant={selectedBadge.variant}>{selectedBadge.label}</Badge>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Total</p>
                    <p className="font-semibold text-accent">{formatCurrency(Number(selectedSale.total ?? 0))}</p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Pagos</p>
                  {(selectedSale.payments ?? []).length === 0 ? (
                    <div className="text-sm text-muted">—</div>
                  ) : (
                    <div className="space-y-2">
                      {(selectedSale.payments ?? []).map((p) => (
                        <div
                          key={p.id ?? `${p.method}-${p.amount}`}
                          className="flex items-center justify-between rounded-xl bg-panel-2 px-3 py-2"
                        >
                          <div>
                            <p className="text-sm font-medium text-text">{p.method}</p>
                            {p.reference ? <p className="text-xs text-muted">{p.reference}</p> : null}
                          </div>
                          <p className="font-semibold text-accent">{formatCurrency(Number(p.amount ?? 0))}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Productos</p>
                  {(selectedSale.items ?? []).length === 0 ? (
                    <div className="text-sm text-muted">—</div>
                  ) : (
                    <div className="space-y-2">
                      {(selectedSale.items ?? []).map((item) => (
                        <div
                          key={item.id ?? `${item.variant_id}-${item.price}-${item.qty}`}
                          className="flex items-center justify-between rounded-xl bg-panel-2 px-3 py-2"
                        >
                          <div>
                            <p className="text-sm font-medium text-text">
                              {item.product_name ?? item.variant_sku ?? item.variant_id}
                            </p>
                            <p className="text-xs text-muted">
                              {Number(item.qty ?? 0)} x {formatCurrency(Number(item.price ?? 0))}
                            </p>
                          </div>
                          <p className="font-semibold text-accent">{formatCurrency(Number(item.line_total ?? 0))}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost">Cerrar</Button>
            </ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default SalesPage;

