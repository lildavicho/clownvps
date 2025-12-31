import { useEffect, useState, useMemo } from "react";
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
import { getDb } from "@/db";
import { formatCurrency } from "@/lib/export";

type Metric = {
  label: string;
  value: string;
  change: string;
  trend: "up" | "down" | "neutral";
  icon: React.ReactNode;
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

export const DashboardPage = () => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [recentSales, setRecentSales] = useState<RecentSale[]>([]);
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const db = await getDb();

      const salesRow = db.get("SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total FROM sales WHERE date(created_at) = date('now')");
      const salesCount = (salesRow?.count as number) ?? 0;
      const salesToday = (salesRow?.total as number) ?? 0;

      const yesterdayRow = db.get("SELECT COALESCE(SUM(total_amount), 0) as total FROM sales WHERE date(created_at) = date('now', '-1 day')");
      const salesYesterday = (yesterdayRow?.total as number) ?? 0;
      const salesChange = salesYesterday > 0 ? ((salesToday - salesYesterday) / salesYesterday) * 100 : 0;

      const lowStock = db.get("SELECT COUNT(*) as count FROM inventory WHERE quantity <= min_quantity AND quantity > 0");
      const lowStockCount = (lowStock?.count as number) ?? 0;

      const outStock = db.get("SELECT COUNT(*) as count FROM inventory WHERE quantity = 0");
      const outStockCount = (outStock?.count as number) ?? 0;

      const totalProducts = db.get("SELECT COUNT(*) as count FROM product_variants");
      const productCount = (totalProducts?.count as number) ?? 0;

      setMetrics([
        {
          label: "Ventas Hoy",
          value: formatCurrency(salesToday),
          change: `${salesChange >= 0 ? "+" : ""}${salesChange.toFixed(1)}%`,
          trend: salesChange >= 0 ? "up" : "down",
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
          value: String(lowStockCount + outStockCount),
          change: outStockCount > 0 ? `${outStockCount} agotados` : "OK",
          trend: outStockCount > 0 || lowStockCount > 0 ? "down" : "neutral",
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

      const sales = db.all(
        "SELECT id, total_amount, payment_method, created_at, (SELECT COUNT(*) FROM sale_items WHERE sale_id = sales.id) as item_count FROM sales ORDER BY created_at DESC LIMIT 5"
      );
      setRecentSales(
        sales.map((s) => ({
          id: `SO-${String(s.id).padStart(4, "0")}`,
          total: (s.total_amount as number) ?? 0,
          paymentMethod: (s.payment_method as string) ?? "efectivo",
          time: new Date(s.created_at as string).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          items: (s.item_count as number) ?? 0,
        }))
      );

      setTopProducts([
        { name: "Spaceman 18K Sandía", sold: 45, revenue: 1260.00 },
        { name: "Elf Bar BC5000 Menta", sold: 38, revenue: 836.00 },
        { name: "Lost Mary MO5000 Mango", sold: 28, revenue: 700.00 },
        { name: "RAZ TN9000 Blue Razz", sold: 24, revenue: 624.00 },
        { name: "Geek Bar Pulse Fresa", sold: 22, revenue: 528.00 },
      ]);

      setLastUpdate(new Date());
    } catch (error) {
      console.error("Error al cargar datos del dashboard:", error);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    void loadData();
    const interval = setInterval(loadData, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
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
          <Button variant="outline" size="sm" onClick={loadData} disabled={isLoading} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
          <Button onClick={() => navigate("/pos")} className="gap-2">
            <ShoppingCart className="h-4 w-4" />
            Nueva Venta
          </Button>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardHeader>
              <CardDescription className="flex items-center gap-2">
                <span className="text-accent">{metric.icon}</span>
                {metric.label}
              </CardDescription>
              <CardTitle className={metric.trend === "down" ? "text-warning" : ""}>
                {metric.value}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                {metric.trend === "up" && <TrendingUp className="h-4 w-4 text-success" />}
                {metric.trend === "down" && <TrendingDown className="h-4 w-4 text-danger" />}
                <Badge
                  variant={metric.trend === "up" ? "success" : metric.trend === "down" ? "warn" : "outline"}
                >
                  {metric.change}
                </Badge>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Quick Actions */}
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

      {/* Two Column Layout */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Sales */}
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
                <p className="mt-2 text-sm text-muted">Sin ventas hoy</p>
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
                      <TableRow key={sale.id} className="cursor-pointer hover:bg-panel-2" onClick={() => navigate("/sales")}>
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

        {/* Top Products */}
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
            <div className="space-y-3">
              {topProducts.map((product, index) => (
                <div
                  key={product.name}
                  className="flex items-center gap-4 rounded-xl bg-panel-2 p-3"
                >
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
