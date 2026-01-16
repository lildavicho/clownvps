/**
 * GlobalMetrics Component
 * Displays system-wide metrics and KPIs (Super Admin only)
 */
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface Metrics {
    totalTenants: number;
    activeTenants: number;
    totalUsers: number;
    totalSales: number;
    totalRevenue: number;
    salesThisMonth: number;
    revenueThisMonth: number;
    pendingSales: number;
    lowStockAlerts: number;
}

// Mock data for demonstration - in production this would come from the API
const MOCK_METRICS: Metrics = {
    totalTenants: 12,
    activeTenants: 10,
    totalUsers: 48,
    totalSales: 2547,
    totalRevenue: 127350.00,
    salesThisMonth: 324,
    revenueThisMonth: 15720.00,
    pendingSales: 8,
    lowStockAlerts: 15,
};

interface MetricCardProps {
    title: string;
    value: string | number;
    subtitle?: string;
    trend?: "up" | "down" | "neutral";
    trendValue?: string;
}

function MetricCard({ title, value, subtitle, trend, trendValue }: MetricCardProps) {
    const trendColors = {
        up: "text-green-400",
        down: "text-red-400",
        neutral: "text-muted",
    };

    const trendIcons = {
        up: "↑",
        down: "↓",
        neutral: "→",
    };

    return (
        <div className="rounded-xl border border-border/50 bg-background/50 p-4 space-y-2">
            <p className="text-xs uppercase tracking-wider text-muted">{title}</p>
            <div className="flex items-end justify-between">
                <p className="text-2xl font-bold text-text">{value}</p>
                {trend && trendValue && (
                    <span className={`text-xs ${trendColors[trend]}`}>
                        {trendIcons[trend]} {trendValue}
                    </span>
                )}
            </div>
            {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
        </div>
    );
}

export function GlobalMetrics() {
    const [metrics, setMetrics] = useState<Metrics | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // In production, fetch from API: GET /api/admin/metrics
        const loadMetrics = async () => {
            setIsLoading(true);
            try {
                await new Promise((resolve) => setTimeout(resolve, 300));
                setMetrics(MOCK_METRICS);
            } catch {
                console.error("Error loading metrics");
            } finally {
                setIsLoading(false);
            }
        };
        void loadMetrics();
    }, []);

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat("es-US", {
            style: "currency",
            currency: "USD",
        }).format(value);
    };

    const formatNumber = (value: number) => {
        return new Intl.NumberFormat("es-ES").format(value);
    };

    if (isLoading) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Métricas Globales</CardTitle>
                    <CardDescription>Vista general del sistema</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-center py-8">
                        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                        <span className="ml-2 text-sm text-muted">Cargando...</span>
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (!metrics) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Métricas Globales</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-sm text-muted">No se pudieron cargar las métricas</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>Métricas Globales</CardTitle>
                <CardDescription>¿Estado general del sistema</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {/* Primary Metrics Row */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <MetricCard
                        title="Tenants Activos"
                        value={`${metrics.activeTenants}/${metrics.totalTenants}`}
                        subtitle="organizaciones"
                        trend="up"
                        trendValue="+2 este mes"
                    />
                    <MetricCard
                        title="Usuarios"
                        value={formatNumber(metrics.totalUsers)}
                        subtitle="registrados"
                        trend="up"
                        trendValue="+5"
                    />
                    <MetricCard
                        title="Ventas Hoy"
                        value={formatNumber(metrics.salesThisMonth)}
                        subtitle={formatCurrency(metrics.revenueThisMonth)}
                        trend="up"
                        trendValue="+12%"
                    />
                    <MetricCard
                        title="Ventas Totales"
                        value={formatNumber(metrics.totalSales)}
                        subtitle={formatCurrency(metrics.totalRevenue)}
                        trend="neutral"
                        trendValue="histórico"
                    />
                </div>

                {/* Alert Metrics */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-3 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-500/20">
                            <span className="text-lg">⏳</span>
                        </div>
                        <div>
                            <p className="text-xl font-bold text-yellow-400">{metrics.pendingSales}</p>
                            <p className="text-xs text-yellow-400/80">Ventas Pendientes</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-orange-500/30 bg-orange-500/10 p-4">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-500/20">
                            <span className="text-lg">⚠️</span>
                        </div>
                        <div>
                            <p className="text-xl font-bold text-orange-400">{metrics.lowStockAlerts}</p>
                            <p className="text-xs text-orange-400/80">Alertas Stock Bajo</p>
                        </div>
                    </div>
                </div>

                {/* Quick Stats */}
                <div className="rounded-xl border border-border/30 bg-background/30 p-4">
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-muted">Ticket promedio:</span>
                        <span className="font-medium text-text">
                            {formatCurrency(metrics.totalRevenue / metrics.totalSales)}
                        </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-sm">
                        <span className="text-muted">Usuarios por tenant:</span>
                        <span className="font-medium text-text">
                            {(metrics.totalUsers / metrics.totalTenants).toFixed(1)} promedio
                        </span>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

export default GlobalMetrics;
