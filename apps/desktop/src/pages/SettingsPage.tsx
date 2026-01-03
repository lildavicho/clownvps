import { useCallback, useEffect, useMemo, useState } from "react";

import {
  AlertCircle,
  Cloud,
  CloudOff,
  Database,
  Download,
  HardDrive,
  Info,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Trash2,
  Upload,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal, ModalBody, ModalClose, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useOffline } from "@/hooks/useOffline";
import { useWebSocket } from "@/lib/websocket/client";
import { getDb, resetDb } from "@/db";
import { ThemeMode, useThemeStore } from "@/store/themeStore";

function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"] as const;
  const idx = Math.min(units.length - 1, Math.floor(Math.log(size) / Math.log(1024)));
  const value = size / 1024 ** idx;
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export const SettingsPage = () => {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const { toast } = useToast();

  const { isOnline, pendingSync, isSyncing, forceSync, formatLastSync } = useOffline();
  const { isConnected: wsConnected } = useWebSocket();

  const [dbPath, setDbPath] = useState<string>("Cargando...");
  const [dbSize, setDbSize] = useState<string>("--");
  const [schemaVersion, setSchemaVersion] = useState<string>("--");

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [showClearHistory, setShowClearHistory] = useState(false);

  const refreshDbInfo = useCallback(async () => {
    try {
      const info = await window.electronAPI?.getDbInfo?.();
      if (info) {
        setDbPath(info.path);
        setDbSize(formatBytes(info.size));
      } else {
        const path = (await window.electronAPI?.getDbPath?.().catch(() => null)) ?? "Ruta no disponible";
        setDbPath(path);
      }
    } catch {
      setDbPath("Ruta no disponible");
    }

    try {
      const db = await getDb();
      const row = db.get("select version from schema_version limit 1;");
      const version = row?.version;
      setSchemaVersion(typeof version === "number" ? `v${version}` : typeof version === "string" ? `v${version}` : "--");
    } catch {
      setSchemaVersion("--");
    }
  }, []);

  useEffect(() => {
    void refreshDbInfo();
  }, [refreshDbInfo]);

  const syncBadge = useMemo(() => {
    if (isSyncing) return { variant: "outline" as const, text: "Sincronizando..." };
    if (isOnline) return { variant: "success" as const, text: "En línea" };
    return { variant: "warn" as const, text: "Sin conexión" };
  }, [isOnline, isSyncing]);

  const handleSyncNow = async () => {
    try {
      const result = await forceSync();
      if (result.success) {
        toast({ title: "Sincronización completa", description: `Sincronizados: ${result.synced}` });
      } else {
        toast({
          title: "Sincronización con errores",
          description: result.errors[0]?.error ?? "Error desconocido",
          variant: "warning",
        });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "No se pudo sincronizar", description: message, variant: "warning" });
    }
  };

  const handleExportDb = async () => {
    setIsExporting(true);
    try {
      const db = await getDb();
      await db.saveNow().catch(() => null);
      const bytes = db.db.export();

      const path = await window.electronAPI?.exportDbBytes?.(bytes);
      if (!path) return;

      toast({ title: "Base de datos exportada", description: path });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "Error al exportar", description: message, variant: "warning" });
    } finally {
      setIsExporting(false);
      void refreshDbInfo();
    }
  };

  const handleImportDb = async () => {
    setIsImporting(true);
    try {
      const bytes = await window.electronAPI?.importDbBytes?.();
      if (!bytes) return;

      const ok = window.confirm(
        "Esto reemplazará tu base de datos local por el respaldo seleccionado. (No borra datos en el servidor). ¿Continuar?"
      );
      if (!ok) return;

      await resetDb();
      const saved = await window.electronAPI?.saveDbBytes?.(bytes);
      if (!saved) {
        toast({ title: "No se pudo importar", variant: "warning" });
        return;
      }

      toast({ title: "Importación completa", description: "Reiniciando..." });
      window.setTimeout(() => window.location.reload(), 400);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "Error al importar", description: message, variant: "warning" });
    } finally {
      setIsImporting(false);
      void refreshDbInfo();
    }
  };

  const handleClearHistory = async () => {
    setIsClearing(true);
    try {
      const db = await getDb();
      const cutoffMs = Date.now() - 30 * 24 * 60 * 60 * 1000;

      const safeRun = (sql: string, params: Array<string | number | null> = []) => {
        try {
          db.run(sql, params);
        } catch {
          // ignore (older schema / optional tables)
        }
      };

      db.transaction(() => {
        // Local sales tables (legacy / optional)
        safeRun("delete from sale_items where sale_id in (select id from sales where date(created_at) < date('now', '-30 day'));");
        safeRun("delete from payments where sale_id in (select id from sales where date(created_at) < date('now', '-30 day'));");
        safeRun("delete from sales where date(created_at) < date('now', '-30 day');");

        // Offline-first sync tables (only already-synced rows)
        safeRun("delete from sales_pending_sync where synced = 1 and created_at < ?;", [cutoffMs]);
        safeRun("delete from sync_queue where synced = 1 and created_at < ?;", [cutoffMs]);

        // Legacy outbox
        safeRun("delete from outbox where sent_at is not null and date(sent_at) < date('now', '-30 day');");
      });

      await db.saveNow().catch(() => null);

      toast({ title: "Historial limpiado", description: "Se eliminaron registros locales mayores a 30 días." });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "Error al limpiar historial", description: message, variant: "warning" });
    } finally {
      setIsClearing(false);
      setShowClearHistory(false);
      void refreshDbInfo();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm uppercase tracking-widest text-muted">Configuración</p>
        <h1 className="text-2xl font-semibold text-text">Preferencias</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {theme === "dark" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            Apariencia
          </CardTitle>
          <CardDescription>Personaliza el aspecto de la aplicación</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-text">Modo de color</p>
              <p className="text-xs text-muted">Cambia entre tema claro y oscuro</p>
            </div>
            <Select value={theme} onValueChange={(value) => setTheme(value as ThemeMode)}>
              <SelectTrigger className="w-40" aria-label="Seleccionar tema">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dark">Oscuro</SelectItem>
                <SelectItem value="light">Claro</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {isOnline ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
            Sincronización
          </CardTitle>
          <CardDescription>Estado de sincronización con la nube</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-panel-2 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-text">Conexión</p>
              <p className="text-xs text-muted">Última sincronización: {formatLastSync()}</p>
            </div>
            <div className="flex items-center gap-2">
              <div className={`h-2 w-2 rounded-full ${wsConnected ? "bg-success" : "bg-muted"}`} />
              <Badge variant={syncBadge.variant}>{syncBadge.text}</Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <span>Pendientes: {pendingSync}</span>
            <span>WebSocket: {wsConnected ? "Conectado" : "Desconectado"}</span>
          </div>

          <Button variant="outline" onClick={() => void handleSyncNow()} disabled={!isOnline || isSyncing} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`} />
            Sincronizar ahora
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Respaldo de datos
          </CardTitle>
          <CardDescription>Exporta y restaura tu base de datos local</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-text">Exportar base de datos</p>
              <p className="text-xs text-muted">Guarda los datos locales en un archivo de respaldo</p>
            </div>
            <Button variant="outline" onClick={() => void handleExportDb()} disabled={isExporting} className="gap-2">
              <Download className="h-4 w-4" />
              {isExporting ? "Exportando..." : "Exportar"}
            </Button>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-text">Importar base de datos</p>
              <p className="text-xs text-muted">Restaura desde un respaldo anterior</p>
            </div>
            <Button variant="outline" onClick={() => void handleImportDb()} disabled={isImporting} className="gap-2">
              <Upload className="h-4 w-4" />
              {isImporting ? "Importando..." : "Importar"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trash2 className="h-5 w-5" />
            Gestión de datos
          </CardTitle>
          <CardDescription>Administra el historial local</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-text">Limpiar historial antiguo</p>
              <p className="text-xs text-muted">Elimina registros locales mayores a 30 días</p>
            </div>
            <Button
              variant="outline"
              onClick={() => setShowClearHistory(true)}
              disabled={isClearing}
              className="gap-2 text-danger hover:bg-danger-light"
            >
              <Trash2 className="h-4 w-4" />
              Limpiar historial
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-5 w-5" />
            Diagnósticos
          </CardTitle>
          <CardDescription>Información del sistema</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-panel-2 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-muted">
                <HardDrive className="h-4 w-4" />
                Ruta de base de datos
              </span>
              <span className="font-mono text-xs text-text break-all">{dbPath}</span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-panel-2 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-muted">
                <Database className="h-4 w-4" />
                Tamaño de base de datos
              </span>
              <span className="font-semibold text-text">{dbSize}</span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-panel-2 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-muted">
                <Shield className="h-4 w-4" />
                Versión de la app
              </span>
              <span className="font-semibold text-text">0.1.0</span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-panel-2 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-muted">
                <Database className="h-4 w-4" />
                Versión del esquema
              </span>
              <Badge variant="outline">{schemaVersion}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Modal open={showClearHistory} onOpenChange={setShowClearHistory}>
        <ModalContent className="w-full max-w-sm mx-auto">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-danger" />
              ¿Limpiar historial?
            </ModalTitle>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">
              Esto elimina registros locales mayores a 30 días (historial/sync). No borra datos en el servidor.
            </p>
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost" disabled={isClearing}>
                Cancelar
              </Button>
            </ModalClose>
            <Button onClick={() => void handleClearHistory()} disabled={isClearing} className="bg-danger hover:bg-danger/90">
              {isClearing ? "Limpiando..." : "Eliminar"}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default SettingsPage;

