import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Download, FileSpreadsheet, FileText, Receipt, TrendingUp } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DateRangePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { api, type Sale, type SalesReport } from "@/lib/api";
import { exportToCSV, exportToExcel, exportToPDF, formatCurrency } from "@/lib/export";

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function formatDate(iso: string): string {
  return iso.slice(0, 10);
}

function safeNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

type DailyRow = {
  date: string;
  sales: number;
  revenue: number;
};

function toDailyRows(report: SalesReport | null): DailyRow[] {
  const rows = (report?.sales_by_date ?? []) as Array<Record<string, unknown>>;
  return rows
    .map((row) => ({
      date: typeof row.date === "string" ? row.date : "",
      sales: safeNumber(row.count),
      revenue: safeNumber(row.revenue),
    }))
    .filter((r) => Boolean(r.date));
}

export const ReportsPage = () => {
  const { toast } = useToast();

  const [startDate, setStartDate] = useState<string>(() => isoDateDaysAgo(30));
  const [endDate, setEndDate] = useState<string>(() => isoDateDaysAgo(0));
  const [viewMode, setViewMode] = useState<"daily" | "transactions">("daily");
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const reportQuery = useQuery({
    queryKey: ["reports-sales", startDate, endDate],
    queryFn: async (): Promise<SalesReport | null> => {
      const response = await api.reports.sales({ from: startDate, to: endDate });
      return response.data ?? null;
    },
    enabled: Boolean(startDate && endDate),
    refetchOnWindowFocus: false,
  });

  const salesQuery = useQuery({
    queryKey: ["reports-transactions", startDate, endDate],
    queryFn: async (): Promise<Sale[]> => {
      const response = await api.sales.getAll({ page: 1, limit: 100, status: "paid", from: startDate, to: endDate });
      return response.data ?? [];
    },
    enabled: Boolean(startDate && endDate) && viewMode === "transactions",
    refetchOnWindowFocus: false,
  });

  const report = reportQuery.data;

  const totals = useMemo(() => {
    const byMethod = report?.sales_by_method ?? [];
    const cash = byMethod.find((m) => m.method === "efectivo")?.total ?? 0;
    const transfer = byMethod.find((m) => m.method === "transferencia")?.total ?? 0;

    return {
      sales: report?.total_sales ?? 0,
      revenue: report?.total_revenue ?? 0,
      avgTicket: report?.avg_ticket ?? 0,
      cash,
      transfer,
      topProduct: report?.top_products?.[0]?.product_name ?? "—",
    };
  }, [report]);

  const dailyRows = useMemo(() => toDailyRows(report ?? null), [report]);

  const handleExportCSV = async () => {
    setIsExporting(true);
    try {
      if (viewMode === "transactions") {
        const rows = (salesQuery.data ?? []).map((s) => ({
          Orden: s.id,
          Fecha: formatDate(s.created_at),
          Total: formatCurrency(Number(s.total ?? 0)),
          Estado: s.status,
        }));
        exportToCSV(rows, `ventas-transacciones-${startDate}_a_${endDate}`);
      } else {
        const rows = dailyRows.map((r) => ({
          Fecha: r.date,
          Ventas: String(r.sales),
          Ingresos: formatCurrency(r.revenue),
          "Ticket Prom.": formatCurrency(r.sales > 0 ? r.revenue / r.sales : 0),
        }));
        exportToCSV(rows, `ventas-resumen-${startDate}_a_${endDate}`);
      }
      toast({ title: "Exportado", description: "Archivo CSV generado" });
    } catch {
      toast({ title: "Error al exportar", description: "No se pudo generar el archivo", variant: "warning" });
    }
    setIsExporting(false);
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      if (viewMode === "transactions") {
        const rows = (salesQuery.data ?? []).map((s) => ({
          Orden: s.id,
          Fecha: formatDate(s.created_at),
          Total: Number(s.total ?? 0),
          Estado: s.status,
        }));
        await exportToExcel(rows, `ventas-transacciones-${startDate}_a_${endDate}`, "Transacciones");
      } else {
        const rows = dailyRows.map((r) => ({
          Fecha: r.date,
          Ventas: r.sales,
          Ingresos: r.revenue,
          "Ticket Prom.": r.sales > 0 ? r.revenue / r.sales : 0,
        }));
        await exportToExcel(rows, `ventas-resumen-${startDate}_a_${endDate}`, "Resumen Diario");
      }
      toast({ title: "Exportado", description: "Archivo Excel descargado" });
    } catch {
      toast({ title: "Error al exportar", description: "No se pudo generar el archivo", variant: "warning" });
    }
    setIsExporting(false);
  };

  const handleExportPDF = async () => {
    setIsExporting(true);
    try {
      const summary = [
        { label: "Total Ventas", value: String(totals.sales) },
        { label: "Ingresos", value: formatCurrency(totals.revenue) },
        { label: "Efectivo", value: formatCurrency(totals.cash) },
        { label: "Transferencia", value: formatCurrency(totals.transfer) },
      ];

      if (viewMode === "transactions") {
        const rows = (salesQuery.data ?? []).map((s) => ({
          Orden: s.id,
          Fecha: formatDate(s.created_at),
          Total: formatCurrency(Number(s.total ?? 0)),
          Estado: s.status,
        }));
        await exportToPDF(rows, `clownvps-ventas-transacciones-${startDate}_a_${endDate}`, "Transacciones de Ventas", {
          orientation: "landscape",
          columns: ["Orden", "Fecha", "Total", "Estado"],
          dateRange: { start: startDate, end: endDate },
          summary,
          showLogo: true,
        });
      } else {
        const rows = dailyRows.map((r) => ({
          Fecha: r.date,
          Ventas: String(r.sales),
          Ingresos: formatCurrency(r.revenue),
          "Ticket Prom.": formatCurrency(r.sales > 0 ? r.revenue / r.sales : 0),
        }));
        await exportToPDF(rows, `clownvps-ventas-resumen-${startDate}_a_${endDate}`, "Resumen Diario de Ventas", {
          orientation: "landscape",
          columns: ["Fecha", "Ventas", "Ingresos", "Ticket Prom."],
          dateRange: { start: startDate, end: endDate },
          summary,
          showLogo: true,
        });
      }
      toast({ title: "Exportado", description: "PDF generado" });
    } catch {
      toast({ title: "Error al exportar", description: "No se pudo generar el PDF", variant: "warning" });
    }
    setIsExporting(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted">Reportes</p>
          <h1 className="text-2xl font-semibold text-text">Analíticas de Ventas</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <DateRangePicker startDate={startDate} endDate={endDate} onStartChange={setStartDate} onEndChange={setEndDate} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
              <TrendingUp className="h-4 w-4" />
              Ingresos Totales
            </CardDescription>
            <CardTitle className="text-accent">{formatCurrency(totals.revenue)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Ticket Promedio</CardDescription>
            <CardTitle>{formatCurrency(totals.avgTicket)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Producto Top</CardDescription>
            <CardTitle className="truncate">{totals.topProduct}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button variant={viewMode === "daily" ? "default" : "outline"} onClick={() => setViewMode("daily")}>
            Resumen Diario
          </Button>
          <Button
            variant={viewMode === "transactions" ? "default" : "outline"}
            onClick={() => setViewMode("transactions")}
          >
            Transacciones
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="gap-2" onClick={() => void handleExportCSV()} disabled={isExporting}>
            <Download className="h-4 w-4" />
            CSV
          </Button>
          <Button variant="outline" className="gap-2" onClick={() => void handleExportExcel()} disabled={isExporting}>
            <FileSpreadsheet className="h-4 w-4" />
            Excel
          </Button>
          <Button className="gap-2" onClick={() => void handleExportPDF()} disabled={isExporting}>
            <FileText className="h-4 w-4" />
            PDF con Logo
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{viewMode === "daily" ? "Resumen Diario" : "Transacciones"}</CardTitle>
          <CardDescription>
            {viewMode === "daily" ? "Desglose de rendimiento por día" : "Listado de ventas (servidor)"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {reportQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando…</div>
          ) : reportQuery.isError ? (
            <EmptyState
              title="No se pudieron cargar reportes"
              description={reportQuery.error instanceof Error ? reportQuery.error.message : "Error desconocido"}
              action={
                <Button variant="outline" onClick={() => void reportQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : viewMode === "daily" ? (
            dailyRows.length === 0 ? (
              <EmptyState title="Sin datos" description="Aún no hay ventas en este rango." />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border/60">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead className="text-center">Ventas</TableHead>
                      <TableHead className="text-right">Ingresos</TableHead>
                      <TableHead className="text-right">Ticket Prom.</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dailyRows.map((row) => (
                      <TableRow key={row.date}>
                        <TableCell className="font-medium">{row.date}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline">{row.sales}</Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold text-accent">{formatCurrency(row.revenue)}</TableCell>
                        <TableCell className="text-right">{formatCurrency(row.sales > 0 ? row.revenue / row.sales : 0)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )
          ) : salesQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando…</div>
          ) : salesQuery.isError ? (
            <EmptyState
              title="No se pudieron cargar transacciones"
              description={salesQuery.error instanceof Error ? salesQuery.error.message : "Error desconocido"}
              action={
                <Button variant="outline" onClick={() => void salesQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : (salesQuery.data?.length ?? 0) === 0 ? (
            <EmptyState title="Sin ventas" description="Aún no hay ventas registradas en este rango." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Orden</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(salesQuery.data ?? []).map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell className="font-mono font-semibold">{sale.id}</TableCell>
                      <TableCell className="text-muted">{formatDate(sale.created_at)}</TableCell>
                      <TableCell className="text-right font-semibold text-accent">{formatCurrency(Number(sale.total ?? 0))}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{sale.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2 text-xs text-muted">
        <Badge variant="outline">Efectivo: {formatCurrency(totals.cash)}</Badge>
        <Badge variant="outline">Transferencia: {formatCurrency(totals.transfer)}</Badge>
      </div>
    </div>
  );
};

export default ReportsPage;
