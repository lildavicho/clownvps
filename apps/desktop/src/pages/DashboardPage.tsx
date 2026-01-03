import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShoppingCart,
  Package,
  Boxes,
  BarChart3,
  TrendingUp,
  TrendingDown,
  DollarSign,
  AlertCircle,
  Clock,
  RefreshCw,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/export";

type Metric = {
  label: string;
  value: string;
  change: string;
  trend: "up" | "down" | "neutral";
  icon: ReactNode;
};

type RecentSale = {
  id: string;
  total: number;
  paymentMethod: string;
  time: string;
  items: number;
};

type TopProduct = {
  name: string;
  sold: number;
  revenue: number;
};

function makeDefaultMetrics(): Metric[] {
  return [
    {
      label: "Ventas Hoy",
      value: formatCurrency(0),
      change: "0%",
      trend: "neutral",
      icon: <DollarSign className="h-5 w-5" />,
    },
    {
      label: "Órdenes",
      value: "0",
      change: "Hoy",
      trend: "neutral",
      icon: <ShoppingCart className="h-5 w-5" />,
    },
    {
      label: "Stock Bajo",
      value: "0",
      change: "OK",
      trend: "neutral",
      icon: <AlertCircle className="h-5 w-5" />,
    },
    {
      label: "Productos",
      value: "0",
      change: "Activos",
      trend: "neutral",
      icon: <Package className="h-5 w-5" />,
    },
  ];
}

export const DashboardPage = () => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(() => new Date());
  const [metrics, setMetrics] = useState<Metric[]>(() => makeDefaultMetrics());
  const [recentSales, setRecentSales] = useState<RecentSale[]>([]);
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const yesterdayIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }, []);
  const weekStartIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return d.toISOString().slice(0, 10);
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [dashboard, yesterdayReport, products, sales, top] = await Promise.all([
        api.reports.dashboard(),
        api.reports.sales({ from: yesterdayIso, to: yesterdayIso }),
        api.products.getAll(),
        api.sales.getAll({ page: 1, limit: 5 }),
        api.reports.topProducts({ from: weekStartIso, to: todayIso, limit: 5 }),
      ]);

      const salesCount = dashboard.data?.today.total_sales ?? 0;
      const salesToday = dashboard.data?.today.total_revenue ?? 0;
      const salesYesterday = yesterdayReport.data?.total_revenue ?? 0;
      const salesChange = salesYesterday > 0 ? ((salesToday - salesYesterday) / salesYesterday) * 100 : 0;
      const lowStockCount = dashboard.data?.lowStockCount ?? 0;
      const productCount = products.data?.length ?? 0;

      setMetrics([
        {
          label: "Ventas Hoy",
          value: formatCurrency(salesToday),
          change: `${salesChange >= 0 ? "+" : ""}${salesChange.toFixed(1)}%`,
          trend: salesChange === 0 ? "neutral" : salesChange >= 0 ? "up" : "down",
          icon: <DollarSign className="h-5 w-5" />,
        },
        {
          label: "Órdenes",
          value: String(salesCount),
          change: "Hoy",
          trend: "neutral",
          icon: <ShoppingCart className="h-5 w-5" />,
        },
        {
          label: "Stock Bajo",
          value: String(lowStockCount),
          change: lowStockCount > 0 ? "Revisar" : "OK",
          trend: lowStockCount > 0 ? "down" : "neutral",
          icon: <AlertCircle className="h-5 w-5" />,
        },
        {
          label: "Productos",
          value: String(productCount),
          change: "Activos",
          trend: "neutral",
          icon: <Package className="h-5 w-5" />,
        },
      ]);

      setRecentSales(
        (sales.data ?? []).map((s) => ({
          id: s.id,
          total: Number(s.total ?? 0),
          paymentMethod: "—",
          time: new Date(s.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          items: 0,
        }))
      );

      setTopProducts(
        (top.data ?? []).map((row) => ({
          name: row.product_name,
          sold: Number(row.quantity_sold ?? 0),
          revenue: Number(row.revenue ?? 0),
        }))
      );

      setLastUpdate(new Date());
    } catch (error) {
      console.error("Error al cargar datos del dashboard:", error);
      setMetrics(makeDefaultMetrics());
      setRecentSales([]);
      setTopProducts([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    const interval = window.setInterval(() => void loadData(), 30000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted">Panel</p>
          <h1 className="text-2xl font-semibold text-text">Vista General</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Clock className="h-4 w-4" />
            Actualizado: {lastUpdate.toLocaleTimeString()}
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={isLoading} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
          <Button onClick={() => navigate("/pos")} className="gap-2">
            <ShoppingCart className="h-4 w-4" />
            Nueva Venta
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardHeader>
              <CardDescription className="flex items-center gap-2">
                <span className="text-accent">{metric.icon}</span>
                {metric.label}
              </CardDescription>
              <CardTitle className={metric.trend === "down" ? "text-warning" : ""}>{metric.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                {metric.trend === "up" ? <TrendingUp className="h-4 w-4 text-success" /> : null}
                {metric.trend === "down" ? <TrendingDown className="h-4 w-4 text-danger" /> : null}
                <Badge variant={metric.trend === "up" ? "success" : metric.trend === "down" ? "warn" : "outline"}>
                  {metric.change}
                </Badge>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: "/pos", icon: ShoppingCart, label: "Punto de Venta", desc: "Iniciar venta" },
          { to: "/products", icon: Package, label: "Productos", desc: "Administrar catálogo" },
          { to: "/inventory", icon: Boxes, label: "Inventario", desc: "Control de stock" },
          { to: "/reports", icon: BarChart3, label: "Reportes", desc: "Analíticas" },
        ].map((action) => (
          <button
            key={action.to}
            onClick={() => navigate(action.to)}
            className="group flex items-center gap-4 rounded-2xl border border-border bg-panel p-4 text-left transition-all hover:border-accent hover:shadow-md"
          >
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-accent/10">
              <action.icon className="h-6 w-6 text-accent" />
            </div>
            <div>
              <p className="font-semibold text-text">{action.label}</p>
              <p className="text-xs text-muted">{action.desc}</p>
            </div>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Ventas Recientes</CardTitle>
                <CardDescription>Últimas transacciones</CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => navigate("/sales")}>
                Ver todas →
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {recentSales.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-panel-2 p-6 text-center">
                <ShoppingCart className="mx-auto h-8 w-8 text-muted" />
                <p className="mt-2 text-sm text-muted">Sin ventas aún</p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => navigate("/pos")}>
                  Realizar primera venta
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Orden</TableHead>
                      <TableHead>Hora</TableHead>
                      <TableHead className="text-center">Items</TableHead>
                      <TableHead>Pago</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentSales.map((sale) => (
                      <TableRow
                        key={sale.id}
                        className="cursor-pointer hover:bg-panel-2"
                        onClick={() => navigate("/sales")}
                      >
                        <TableCell className="font-medium">{sale.id}</TableCell>
                        <TableCell className="text-muted">{sale.time}</TableCell>
                        <TableCell className="text-center">{sale.items}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{sale.paymentMethod}</Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold text-accent">
                          {formatCurrency(sale.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Productos Top</CardTitle>
                <CardDescription>Más vendidos esta semana</CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => navigate("/products")}>
                Ver todos →
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {topProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-panel-2 p-6 text-center">
                <Package className="mx-auto h-8 w-8 text-muted" />
                <p className="mt-2 text-sm text-muted">Sin datos aún</p>
              </div>
            ) : (
              <div className="space-y-3">
                {topProducts.map((product, index) => (
                  <div key={`${product.name}-${index}`} className="flex items-center gap-4 rounded-xl bg-panel-2 p-3">
                    <div className="grid h-8 w-8 place-items-center rounded-lg bg-accent/20 text-sm font-bold text-accent">
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="truncate font-medium text-text">{product.name}</p>
                      <p className="text-xs text-muted">{product.sold} vendidos</p>
                    </div>
                    <p className="font-semibold text-accent">{formatCurrency(product.revenue)}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default DashboardPage;

