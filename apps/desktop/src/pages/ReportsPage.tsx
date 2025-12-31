import { useState, useMemo } from "react";
import {
  Calendar,
  Download,
  FileText,
  FileSpreadsheet,
  BarChart3,
  TrendingUp,
  DollarSign,
  Receipt,
  Filter,
  Banknote,
  CreditCard,
  Clock,
  User,
  Eye,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import {
  exportToCSV,
  exportToExcel,
  exportToPDF,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatTime,
} from "@/lib/export";

// Tipo para transacción individual detallada
type SaleTransaction = {
  id: string;
  orderNumber: string;
  date: string;
  time: string;
  datetime: string;
  cashier: string;
  customer: string | null;
  items: number;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  cashAmount: number;
  transferAmount: number;
  paymentMethod: "efectivo" | "transferencia" | "mixto";
  status: "completada" | "anulada";
};

// Tipo para resumen diario
type DailySummary = {
  date: string;
  sales: number;
  revenue: number;
  avgTicket: number;
  productsSold: number;
  topProduct: string;
  cashSales: number;
  transferSales: number;
};

// Mock de transacciones detalladas
const MOCK_TRANSACTIONS: SaleTransaction[] = [
  { id: "1", orderNumber: "V-20241229-001", date: "2024-12-29", time: "09:15:32", datetime: "2024-12-29T09:15:32", cashier: "María García", customer: null, items: 2, subtotal: 56.00, discount: 0, tax: 0, total: 56.00, cashAmount: 56.00, transferAmount: 0, paymentMethod: "efectivo", status: "completada" },
  { id: "2", orderNumber: "V-20241229-002", date: "2024-12-29", time: "10:23:45", datetime: "2024-12-29T10:23:45", cashier: "María García", customer: "Juan Pérez", items: 3, subtotal: 84.00, discount: 5.00, tax: 0, total: 79.00, cashAmount: 40.00, transferAmount: 39.00, paymentMethod: "mixto", status: "completada" },
  { id: "3", orderNumber: "V-20241229-003", date: "2024-12-29", time: "11:45:10", datetime: "2024-12-29T11:45:10", cashier: "Carlos Ruiz", customer: null, items: 1, subtotal: 28.00, discount: 0, tax: 0, total: 28.00, cashAmount: 0, transferAmount: 28.00, paymentMethod: "transferencia", status: "completada" },
  { id: "4", orderNumber: "V-20241229-004", date: "2024-12-29", time: "14:30:22", datetime: "2024-12-29T14:30:22", cashier: "María García", customer: null, items: 4, subtotal: 112.00, discount: 10.00, tax: 0, total: 102.00, cashAmount: 102.00, transferAmount: 0, paymentMethod: "efectivo", status: "completada" },
  { id: "5", orderNumber: "V-20241229-005", date: "2024-12-29", time: "16:12:55", datetime: "2024-12-29T16:12:55", cashier: "Carlos Ruiz", customer: "Ana Martínez", items: 2, subtotal: 50.00, discount: 0, tax: 0, total: 50.00, cashAmount: 0, transferAmount: 50.00, paymentMethod: "transferencia", status: "completada" },
  { id: "6", orderNumber: "V-20241228-001", date: "2024-12-28", time: "09:05:12", datetime: "2024-12-28T09:05:12", cashier: "María García", customer: null, items: 1, subtotal: 28.00, discount: 0, tax: 0, total: 28.00, cashAmount: 28.00, transferAmount: 0, paymentMethod: "efectivo", status: "completada" },
  { id: "7", orderNumber: "V-20241228-002", date: "2024-12-28", time: "10:45:33", datetime: "2024-12-28T10:45:33", cashier: "Carlos Ruiz", customer: null, items: 2, subtotal: 56.00, discount: 0, tax: 0, total: 56.00, cashAmount: 30.00, transferAmount: 26.00, paymentMethod: "mixto", status: "completada" },
  { id: "8", orderNumber: "V-20241228-003", date: "2024-12-28", time: "13:22:18", datetime: "2024-12-28T13:22:18", cashier: "María García", customer: "Pedro López", items: 5, subtotal: 140.00, discount: 15.00, tax: 0, total: 125.00, cashAmount: 125.00, transferAmount: 0, paymentMethod: "efectivo", status: "completada" },
];

// Mock de resumen diario (calculado de transacciones)
const MOCK_DAILY: DailySummary[] = [
  { date: "2024-12-29", sales: 5, revenue: 315.00, avgTicket: 63.00, productsSold: 12, topProduct: "Spaceman 18K", cashSales: 198.00, transferSales: 117.00 },
  { date: "2024-12-28", sales: 3, revenue: 209.00, avgTicket: 69.67, productsSold: 8, topProduct: "Elf Bar BC5000", cashSales: 183.00, transferSales: 26.00 },
  { date: "2024-12-27", sales: 18, revenue: 412.75, avgTicket: 22.93, productsSold: 28, topProduct: "Lost Mary MO5000", cashSales: 280.00, transferSales: 132.75 },
  { date: "2024-12-26", sales: 27, revenue: 756.20, avgTicket: 28.01, productsSold: 48, topProduct: "Spaceman 18K", cashSales: 456.20, transferSales: 300.00 },
  { date: "2024-12-25", sales: 12, revenue: 298.00, avgTicket: 24.83, productsSold: 18, topProduct: "RAZ TN9000", cashSales: 198.00, transferSales: 100.00 },
];

const CASHIERS = ["todos", "María García", "Carlos Ruiz"];

export const ReportsPage = () => {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<"all" | "efectivo" | "transferencia" | "mixto">("all");
  const [cashierFilter, setCashierFilter] = useState("todos");
  const [viewMode, setViewMode] = useState<"daily" | "detailed">("daily");
  const [isExporting, setIsExporting] = useState(false);
  const { toast } = useToast();

  // Filtrar transacciones
  const filteredTransactions = useMemo(() => {
    return MOCK_TRANSACTIONS.filter((tx) => {
      if (startDate && tx.date < startDate) return false;
      if (endDate && tx.date > endDate) return false;
      if (paymentFilter !== "all" && tx.paymentMethod !== paymentFilter) return false;
      if (cashierFilter !== "todos" && tx.cashier !== cashierFilter) return false;
      return tx.status === "completada";
    });
  }, [startDate, endDate, paymentFilter, cashierFilter]);

  // Filtrar resumen diario
  const filteredDaily = useMemo(() => {
    return MOCK_DAILY.filter((row) => {
      if (startDate && row.date < startDate) return false;
      if (endDate && row.date > endDate) return false;
      return true;
    });
  }, [startDate, endDate]);

  // Calcular totales
  const totals = useMemo(() => {
    if (viewMode === "detailed") {
      return {
        sales: filteredTransactions.length,
        revenue: filteredTransactions.reduce((sum, tx) => sum + tx.total, 0),
        cashTotal: filteredTransactions.reduce((sum, tx) => sum + tx.cashAmount, 0),
        transferTotal: filteredTransactions.reduce((sum, tx) => sum + tx.transferAmount, 0),
        avgTicket: filteredTransactions.length > 0
          ? filteredTransactions.reduce((sum, tx) => sum + tx.total, 0) / filteredTransactions.length
          : 0,
        productsSold: filteredTransactions.reduce((sum, tx) => sum + tx.items, 0),
      };
    }
    return {
      sales: filteredDaily.reduce((sum, r) => sum + r.sales, 0),
      revenue: filteredDaily.reduce((sum, r) => sum + r.revenue, 0),
      cashTotal: filteredDaily.reduce((sum, r) => sum + r.cashSales, 0),
      transferTotal: filteredDaily.reduce((sum, r) => sum + r.transferSales, 0),
      avgTicket: filteredDaily.length > 0
        ? filteredDaily.reduce((sum, r) => sum + r.avgTicket, 0) / filteredDaily.length
        : 0,
      productsSold: filteredDaily.reduce((sum, r) => sum + r.productsSold, 0),
    };
  }, [viewMode, filteredTransactions, filteredDaily]);

  // Export CSV
  const handleExportCSV = () => {
    if (viewMode === "detailed") {
      const data = filteredTransactions.map((tx) => ({
        "Orden": tx.orderNumber,
        "Fecha": tx.date,
        "Hora": tx.time,
        "Cajero": tx.cashier,
        "Cliente": tx.customer || "-",
        "Items": tx.items,
        "Subtotal": tx.subtotal.toFixed(2),
        "Descuento": tx.discount.toFixed(2),
        "Total": tx.total.toFixed(2),
        "Efectivo": tx.cashAmount.toFixed(2),
        "Transferencia": tx.transferAmount.toFixed(2),
        "Método": tx.paymentMethod,
      }));
      exportToCSV(data, `ventas-detallado-${formatDate(new Date())}`);
    } else {
      const data = filteredDaily.map((r) => ({
        Fecha: r.date,
        Ventas: r.sales,
        Ingresos: r.revenue.toFixed(2),
        "Ticket Promedio": r.avgTicket.toFixed(2),
        "Productos Vendidos": r.productsSold,
        "Producto Top": r.topProduct,
        "Efectivo": r.cashSales.toFixed(2),
        "Transferencia": r.transferSales.toFixed(2),
      }));
      exportToCSV(data, `ventas-resumen-${formatDate(new Date())}`);
    }
    toast({ title: "Exportado", description: "Archivo CSV descargado" });
  };

  // Export Excel
  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      if (viewMode === "detailed") {
        const data = filteredTransactions.map((tx) => ({
          "Orden": tx.orderNumber,
          "Fecha": tx.date,
          "Hora": tx.time,
          "Cajero": tx.cashier,
          "Cliente": tx.customer || "-",
          "Items": tx.items,
          "Subtotal": tx.subtotal,
          "Descuento": tx.discount,
          "Total": tx.total,
          "Efectivo": tx.cashAmount,
          "Transferencia": tx.transferAmount,
          "Método": tx.paymentMethod,
        }));
        await exportToExcel(data, `ventas-detallado-${formatDate(new Date())}`, "Transacciones");
      } else {
        const data = filteredDaily.map((r) => ({
          Fecha: r.date,
          Ventas: r.sales,
          Ingresos: r.revenue,
          "Ticket Promedio": r.avgTicket,
          "Productos Vendidos": r.productsSold,
          "Producto Top": r.topProduct,
          "Efectivo": r.cashSales,
          "Transferencia": r.transferSales,
        }));
        await exportToExcel(data, `ventas-resumen-${formatDate(new Date())}`, "Resumen Diario");
      }
      toast({ title: "Exportado", description: "Archivo Excel descargado" });
    } catch {
      toast({ title: "Error al exportar", description: "No se pudo generar el archivo", variant: "warning" });
    }
    setIsExporting(false);
  };

  // Export PDF con branding
  const handleExportPDF = async () => {
    setIsExporting(true);
    try {
      const dateRange = startDate && endDate ? { start: startDate, end: endDate } : undefined;
      const summary = [
        { label: "Total Ventas", value: String(totals.sales) },
        { label: "Ingresos", value: formatCurrency(totals.revenue) },
        { label: "Efectivo", value: formatCurrency(totals.cashTotal) },
        { label: "Transferencia", value: formatCurrency(totals.transferTotal) },
      ];

      if (viewMode === "detailed") {
        const data = filteredTransactions.map((tx) => ({
          "Orden": tx.orderNumber,
          "Fecha": tx.date,
          "Hora": tx.time,
          "Cajero": tx.cashier,
          "Total": formatCurrency(tx.total),
          "Método": tx.paymentMethod,
        }));
        await exportToPDF(
          data,
          `clownvps-ventas-detallado-${formatDate(new Date())}`,
          "Reporte Detallado de Ventas",
          {
            orientation: "landscape",
            columns: ["Orden", "Fecha", "Hora", "Cajero", "Total", "Método"],
            dateRange,
            summary,
            showLogo: true,
          }
        );
      } else {
        const data = filteredDaily.map((r) => ({
          "Fecha": r.date,
          "Ventas": String(r.sales),
          "Ingresos": formatCurrency(r.revenue),
          "Ticket Prom.": formatCurrency(r.avgTicket),
          "Efectivo": formatCurrency(r.cashSales),
          "Transfer.": formatCurrency(r.transferSales),
        }));
        await exportToPDF(
          data,
          `clownvps-ventas-resumen-${formatDate(new Date())}`,
          "Resumen Diario de Ventas",
          {
            orientation: "landscape",
            columns: ["Fecha", "Ventas", "Ingresos", "Ticket Prom.", "Efectivo", "Transfer."],
            dateRange,
            summary,
            showLogo: true,
          }
        );
      }
      toast({ title: "Exportado", description: "PDF generado con branding Clown VPS" });
    } catch {
      toast({ title: "Error al exportar", description: "No se pudo generar el PDF", variant: "warning" });
    }
    setIsExporting(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted">Reportes</p>
          <h1 className="text-2xl font-semibold text-text">Analíticas de Ventas</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <DateRangePicker
            startDate={startDate}
            endDate={endDate}
            onStartChange={setStartDate}
            onEndChange={setEndDate}
          />
          <Select value={paymentFilter} onValueChange={(v) => setPaymentFilter(v as typeof paymentFilter)}>
            <SelectTrigger className="w-40" aria-label="Filtrar por método de pago">
              <Filter className="mr-2 h-4 w-4" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los Pagos</SelectItem>
              <SelectItem value="efectivo">Efectivo</SelectItem>
              <SelectItem value="transferencia">Transferencia</SelectItem>
              <SelectItem value="mixto">Mixto</SelectItem>
            </SelectContent>
          </Select>
          <Select value={cashierFilter} onValueChange={setCashierFilter}>
            <SelectTrigger className="w-40" aria-label="Filtrar por cajero">
              <User className="mr-2 h-4 w-4" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CASHIERS.map((c) => (
                <SelectItem key={c} value={c}>
                  {c === "todos" ? "Todos los Cajeros" : c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <Receipt className="h-4 w-4" />
              Total Ventas
            </CardDescription>
            <CardTitle>{totals.sales}</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant="success">Período</Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Ingresos Totales
            </CardDescription>
            <CardTitle className="text-accent">{formatCurrency(totals.revenue)}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="gap-1">
                <Banknote className="h-3 w-3" />
                {formatCurrency(totals.cashTotal)}
              </Badge>
              <Badge variant="outline" className="gap-1">
                <CreditCard className="h-3 w-3" />
                {formatCurrency(totals.transferTotal)}
              </Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Ticket Promedio
            </CardDescription>
            <CardTitle>{formatCurrency(totals.avgTicket)}</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant="outline">Por transacción</Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              Productos Vendidos
            </CardDescription>
            <CardTitle>{totals.productsSold}</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant="outline">Unidades</Badge>
          </CardContent>
        </Card>
      </div>

      {/* View Mode Toggle + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant={viewMode === "daily" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("daily")}
            className="gap-2"
          >
            <Calendar className="h-4 w-4" />
            Resumen Diario
          </Button>
          <Button
            variant={viewMode === "detailed" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("detailed")}
            className="gap-2"
          >
            <Eye className="h-4 w-4" />
            Transacciones
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={handleExportCSV} className="gap-2">
            <FileText className="h-4 w-4" />
            CSV
          </Button>
          <Button variant="outline" onClick={handleExportExcel} disabled={isExporting} className="gap-2">
            <FileSpreadsheet className="h-4 w-4" />
            Excel
          </Button>
          <Button onClick={handleExportPDF} disabled={isExporting} className="gap-2">
            <Download className="h-4 w-4" />
            PDF con Logo
          </Button>
        </div>
      </div>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {viewMode === "daily" ? (
              <>
                <Calendar className="h-5 w-5" />
                Resumen Diario
              </>
            ) : (
              <>
                <Clock className="h-5 w-5" />
                Transacciones Detalladas
              </>
            )}
          </CardTitle>
          <CardDescription>
            {viewMode === "daily"
              ? "Desglose de rendimiento por día"
              : "Registro completo con hora exacta de cada venta"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {viewMode === "daily" ? (
            filteredDaily.length === 0 ? (
              <EmptyState
                title="Sin datos"
                description="Ajusta el rango de fechas"
                icon={<Calendar className="h-6 w-6" />}
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead className="text-center">Ventas</TableHead>
                      <TableHead className="text-right">Ingresos</TableHead>
                      <TableHead className="text-right">Ticket Prom.</TableHead>
                      <TableHead className="text-center">Productos</TableHead>
                      <TableHead>Producto Top</TableHead>
                      <TableHead className="text-right">Efectivo</TableHead>
                      <TableHead className="text-right">Transferencia</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDaily.map((row) => (
                      <TableRow key={row.date}>
                        <TableCell className="font-medium">{row.date}</TableCell>
                        <TableCell className="text-center">{row.sales}</TableCell>
                        <TableCell className="text-right font-semibold text-accent">
                          {formatCurrency(row.revenue)}
                        </TableCell>
                        <TableCell className="text-right">{formatCurrency(row.avgTicket)}</TableCell>
                        <TableCell className="text-center">{row.productsSold}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{row.topProduct}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-success">
                          {formatCurrency(row.cashSales)}
                        </TableCell>
                        <TableCell className="text-right text-info">
                          {formatCurrency(row.transferSales)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )
          ) : (
            filteredTransactions.length === 0 ? (
              <EmptyState
                title="Sin transacciones"
                description="Ajusta los filtros para ver resultados"
                icon={<Receipt className="h-6 w-6" />}
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Orden</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Hora</TableHead>
                      <TableHead>Cajero</TableHead>
                      <TableHead className="text-center">Items</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Efectivo</TableHead>
                      <TableHead className="text-right">Transfer.</TableHead>
                      <TableHead className="text-center">Método</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTransactions.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell className="font-mono text-sm">{tx.orderNumber}</TableCell>
                        <TableCell>{tx.date}</TableCell>
                        <TableCell className="font-mono text-sm text-muted">{tx.time}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <User className="h-3 w-3 text-muted" />
                            {tx.cashier}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">{tx.items}</TableCell>
                        <TableCell className="text-right font-semibold text-accent">
                          {formatCurrency(tx.total)}
                        </TableCell>
                        <TableCell className="text-right text-success">
                          {tx.cashAmount > 0 ? formatCurrency(tx.cashAmount) : "—"}
                        </TableCell>
                        <TableCell className="text-right text-info">
                          {tx.transferAmount > 0 ? formatCurrency(tx.transferAmount) : "—"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={
                              tx.paymentMethod === "efectivo"
                                ? "success"
                                : tx.paymentMethod === "transferencia"
                                  ? "outline"
                                  : "warn"
                            }
                          >
                            {tx.paymentMethod}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )
          )}
        </CardContent>
      </Card>
    </div>
  );
};
