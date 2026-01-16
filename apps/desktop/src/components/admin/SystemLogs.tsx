/**
 * SystemLogs Component
 * Displays system audit logs and events (Super Admin only)
 */
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface LogEntry {
    id: string;
    timestamp: string;
    type: "info" | "warning" | "error" | "security";
    action: string;
    user_email: string | null;
    tenant_name: string | null;
    ip_address: string | null;
    details: string;
}

// Mock data for demonstration - in production this would come from the API
const MOCK_LOGS: LogEntry[] = [
    {
        id: "log-001",
        timestamp: new Date().toISOString(),
        type: "info",
        action: "USER_LOGIN",
        user_email: "admin@tienda.com",
        tenant_name: "Tienda Principal",
        ip_address: "192.168.1.100",
        details: "Inicio de sesión exitoso",
    },
    {
        id: "log-002",
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        type: "security",
        action: "PASSWORD_CHANGE",
        user_email: "vendedor@tienda.com",
        tenant_name: "Tienda Principal",
        ip_address: "192.168.1.105",
        details: "Contraseña actualizada por el usuario",
    },
    {
        id: "log-003",
        timestamp: new Date(Date.now() - 7200000).toISOString(),
        type: "warning",
        action: "LOW_STOCK",
        user_email: null,
        tenant_name: "Tienda Principal",
        ip_address: null,
        details: "Producto 'Vape Cherry 5000' tiene stock bajo (5 unidades)",
    },
    {
        id: "log-004",
        timestamp: new Date(Date.now() - 10800000).toISOString(),
        type: "info",
        action: "SALE_CREATED",
        user_email: "vendedor@tienda.com",
        tenant_name: "Tienda Principal",
        ip_address: "192.168.1.105",
        details: "Venta #1234 creada por $150.00",
    },
    {
        id: "log-005",
        timestamp: new Date(Date.now() - 86400000).toISOString(),
        type: "error",
        action: "SYNC_FAILED",
        user_email: null,
        tenant_name: "Sucursal Norte",
        ip_address: null,
        details: "Error de sincronización: timeout de conexión",
    },
];

const typeColors: Record<LogEntry["type"], string> = {
    info: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    warning: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
    error: "bg-red-500/20 text-red-400 border-red-500/30",
    security: "bg-purple-500/20 text-purple-400 border-purple-500/30",
};

const typeLabels: Record<LogEntry["type"], string> = {
    info: "Info",
    warning: "Alerta",
    error: "Error",
    security: "Seguridad",
};

export function SystemLogs() {
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filter, setFilter] = useState<LogEntry["type"] | "all">("all");

    useEffect(() => {
        // In production, fetch from API: GET /api/admin/logs
        const loadLogs = async () => {
            setIsLoading(true);
            try {
                await new Promise((resolve) => setTimeout(resolve, 400));
                setLogs(MOCK_LOGS);
            } catch {
                console.error("Error loading logs");
            } finally {
                setIsLoading(false);
            }
        };
        void loadLogs();
    }, []);

    const filteredLogs = filter === "all" ? logs : logs.filter((log) => log.type === filter);

    const formatTimestamp = (timestamp: string) => {
        const date = new Date(timestamp);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return "Ahora";
        if (diffMins < 60) return `Hace ${diffMins} min`;
        if (diffHours < 24) return `Hace ${diffHours}h`;
        if (diffDays < 7) return `Hace ${diffDays} día${diffDays > 1 ? "s" : ""}`;
        return date.toLocaleDateString("es-ES");
    };

    if (isLoading) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Logs del Sistema</CardTitle>
                    <CardDescription>Actividad y eventos</CardDescription>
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

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle>Logs del Sistema</CardTitle>
                        <CardDescription>
                            {filteredLogs.length} evento{filteredLogs.length !== 1 ? "s" : ""}
                        </CardDescription>
                    </div>
                    <div className="flex gap-1">
                        {(["all", "info", "warning", "error", "security"] as const).map((type) => (
                            <Button
                                key={type}
                                variant={filter === type ? "default" : "ghost"}
                                size="sm"
                                onClick={() => setFilter(type)}
                                className="text-xs"
                            >
                                {type === "all" ? "Todos" : typeLabels[type]}
                            </Button>
                        ))}
                    </div>
                </div>
            </CardHeader>
            <CardContent className="space-y-2 max-h-[400px] overflow-y-auto">
                {filteredLogs.length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted">No hay logs para mostrar</p>
                ) : (
                    filteredLogs.map((log) => (
                        <div
                            key={log.id}
                            className="flex items-start gap-3 rounded-lg border border-border/50 bg-background/50 p-3"
                        >
                            <Badge className={`mt-0.5 ${typeColors[log.type]}`}>
                                {typeLabels[log.type]}
                            </Badge>
                            <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-medium text-sm text-text truncate">
                                        {log.action.replace(/_/g, " ")}
                                    </span>
                                    <span className="text-xs text-muted whitespace-nowrap">
                                        {formatTimestamp(log.timestamp)}
                                    </span>
                                </div>
                                <p className="text-xs text-muted truncate">{log.details}</p>
                                <div className="flex gap-3 text-xs text-muted/70">
                                    {log.user_email && <span>👤 {log.user_email}</span>}
                                    {log.tenant_name && <span>🏢 {log.tenant_name}</span>}
                                    {log.ip_address && <span>🌐 {log.ip_address}</span>}
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </CardContent>
        </Card>
    );
}

export default SystemLogs;
