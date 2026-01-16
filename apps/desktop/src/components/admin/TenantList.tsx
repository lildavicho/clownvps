/**
 * TenantList Component
 * Displays and manages tenants in the system (Super Admin only)
 */
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

interface Tenant {
    id: string;
    name: string;
    slug: string;
    status: "active" | "trial" | "expired" | "suspended";
    subscription_ends_at: string | null;
    trial_ends_at: string | null;
    created_at: string;
    user_count: number;
    branch_count: number;
}

// Mock data for demonstration - in production this would come from the API
const MOCK_TENANTS: Tenant[] = [
    {
        id: "tenant-001",
        name: "Tienda Principal",
        slug: "tienda-principal",
        status: "active",
        subscription_ends_at: "2025-12-31",
        trial_ends_at: null,
        created_at: "2024-01-15",
        user_count: 5,
        branch_count: 2,
    },
    {
        id: "tenant-002",
        name: "Sucursal Norte",
        slug: "sucursal-norte",
        status: "trial",
        subscription_ends_at: null,
        trial_ends_at: "2024-02-28",
        created_at: "2024-02-01",
        user_count: 2,
        branch_count: 1,
    },
];

const statusColors: Record<Tenant["status"], string> = {
    active: "bg-green-500/20 text-green-400 border-green-500/30",
    trial: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
    expired: "bg-red-500/20 text-red-400 border-red-500/30",
    suspended: "bg-gray-500/20 text-gray-400 border-gray-500/30",
};

const statusLabels: Record<Tenant["status"], string> = {
    active: "Activo",
    trial: "Prueba",
    expired: "Expirado",
    suspended: "Suspendido",
};

export function TenantList() {
    const { toast } = useToast();
    const [tenants, setTenants] = useState<Tenant[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // In production, fetch from API: GET /api/admin/tenants
        const loadTenants = async () => {
            setIsLoading(true);
            try {
                // Simulated API call
                await new Promise((resolve) => setTimeout(resolve, 500));
                setTenants(MOCK_TENANTS);
            } catch (error) {
                toast({
                    title: "Error",
                    description: "No se pudieron cargar los tenants",
                    variant: "warning",
                });
            } finally {
                setIsLoading(false);
            }
        };
        void loadTenants();
    }, [toast]);

    const handleViewTenant = (tenantId: string) => {
        toast({
            title: "Navegando",
            description: `Abriendo detalles de tenant: ${tenantId}`,
        });
    };

    if (isLoading) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Tenants</CardTitle>
                    <CardDescription>Gestión de organizaciones</CardDescription>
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
                        <CardTitle>Tenants</CardTitle>
                        <CardDescription>
                            {tenants.length} organización{tenants.length !== 1 ? "es" : ""} registrada{tenants.length !== 1 ? "s" : ""}
                        </CardDescription>
                    </div>
                    <Button variant="outline" size="sm">
                        + Nuevo Tenant
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="space-y-3">
                {tenants.length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted">No hay tenants registrados</p>
                ) : (
                    tenants.map((tenant) => (
                        <div
                            key={tenant.id}
                            className="flex items-center justify-between rounded-lg border border-border/50 bg-background/50 p-4"
                        >
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <span className="font-medium text-text">{tenant.name}</span>
                                    <Badge className={statusColors[tenant.status]}>
                                        {statusLabels[tenant.status]}
                                    </Badge>
                                </div>
                                <div className="flex gap-4 text-xs text-muted">
                                    <span>{tenant.user_count} usuarios</span>
                                    <span>{tenant.branch_count} sucursal{tenant.branch_count !== 1 ? "es" : ""}</span>
                                    <span>Desde {new Date(tenant.created_at).toLocaleDateString("es-ES")}</span>
                                </div>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleViewTenant(tenant.id)}
                            >
                                Ver →
                            </Button>
                        </div>
                    ))
                )}
            </CardContent>
        </Card>
    );
}

export default TenantList;
