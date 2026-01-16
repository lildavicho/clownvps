import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/contexts/AuthContext";
import { clearAllCache } from "@/lib/db/localDB";
import { useOffline } from "@/hooks/useOffline";

// Super Admin Components
import { TenantList } from "@/components/admin/TenantList";
import { SystemLogs } from "@/components/admin/SystemLogs";
import { GlobalMetrics } from "@/components/admin/GlobalMetrics";

export function SuperAdminDashboard() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { isOnline, lastSync, pendingSync, isSyncing, forceSync } = useOffline();
  const [isClearing, setIsClearing] = useState<boolean>(false);

  const isSuperAdmin = user?.role === "super_admin" || user?.role === "reseller_admin";
  if (!isSuperAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="w-full max-w-md rounded-2xl border border-border bg-panel p-6 text-center">
          <p className="text-sm uppercase tracking-widest text-muted">Acceso denegado</p>
          <h1 className="mt-2 text-xl font-semibold text-text">Area solo para administradores</h1>
          <p className="mt-2 text-sm text-muted">Tu usuario no tiene el rol requerido.</p>
        </div>
      </div>
    );
  }

  const handleForceSync = async () => {
    try {
      const result = await forceSync();
      if (result.success) {
        toast({ title: "Sincronizacion completa", description: `Synced: ${result.synced}` });
      } else {
        toast({
          title: "Sincronizacion con errores",
          description: result.errors[0]?.error ?? "Error desconocido",
          variant: "warning",
        });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "No se pudo sincronizar", description: message, variant: "warning" });
    }
  };

  const handleClearCache = async () => {
    const ok = window.confirm("Borrar cache local y cola de sincronizacion? Esto no borra datos en el servidor.");
    if (!ok) return;
    setIsClearing(true);
    try {
      clearAllCache();
      toast({ title: "Cache local borrado", description: "Se limpiaron tablas locales." });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "No se pudo borrar cache", description: message, variant: "warning" });
    } finally {
      setIsClearing(false);
    }
  };

  const lastSyncLabel = lastSync ? lastSync.toLocaleString() : "Nunca";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Admin</h1>
        <p className="text-sm text-muted">Herramientas de operacion (offline-first, sync, diagnostico).</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Sesion</CardTitle>
            <CardDescription>Contexto autenticado</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted">User</span>
              <span className="font-medium text-text">{user?.email ?? "-"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Tenant</span>
              <span className="font-medium text-text">{user?.tenant_id ?? "-"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Role</span>
              <span className="font-medium text-text">{user?.role ?? "-"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Permissions</span>
              <span className="font-medium text-text">{user?.permissions?.length ?? 0}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sync</CardTitle>
            <CardDescription>Estado offline-first</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted">Online</span>
              <span className="font-medium text-text">{isOnline ? "Si" : "No"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Syncing</span>
              <span className="font-medium text-text">{isSyncing ? "Si" : "No"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Ultimo sync</span>
              <span className="font-medium text-text">{lastSyncLabel}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Pendientes</span>
              <span className="font-medium text-text">{pendingSync}</span>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button onClick={() => void handleForceSync()} disabled={isSyncing}>
                Forzar sync
              </Button>
              <Button variant="outline" onClick={() => void handleClearCache()} disabled={isClearing}>
                Borrar cache local
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Global Metrics Section */}
      <GlobalMetrics />

      {/* Tenant Management Section */}
      <div className="grid gap-6 lg:grid-cols-2">
        <TenantList />
        <SystemLogs />
      </div>
    </div>
  );
}

export default SuperAdminDashboard;

