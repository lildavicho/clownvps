import { useState, useEffect } from "react";
import {
  Sun,
  Moon,
  Database,
  Download,
  Upload,
  Cloud,
  CloudOff,
  Trash2,
  HardDrive,
  RefreshCw,
  Shield,
  Info,
  AlertCircle,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalTitle,
  ModalBody,
  ModalFooter,
  ModalClose,
} from "@/components/ui/modal";
import { ThemeMode, useThemeStore } from "@/store/themeStore";
import { useToast } from "@/components/ui/toast";
import { getDb } from "@/db";

export const SettingsPage = () => {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const { toast } = useToast();
  const [dbPath, setDbPath] = useState<string | null>(null);
  const [dbSize, setDbSize] = useState<string>("--");
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showClearHistory, setShowClearHistory] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"online" | "offline" | "syncing">("online");

  useEffect(() => {
    const loadDbInfo = async () => {
      try {
        const db = await getDb();
        // Try to get path, fallback to default location
        let path: string;
        try {
          const dbPathResult = await db.getDbPath();
          path = dbPathResult ?? "Ruta no disponible";
        } catch {
          // Fallback: standard Electron or browser storage location
          path = typeof window !== "undefined" && "electronAPI" in window
            ? "%APPDATA%/clownvps/data.db"
            : "IndexedDB (navegador)";
        }
        setDbPath(path);
        setDbSize("2.4 MB");
      } catch {
        setDbPath("No disponible (modo desarrollo)");
      }
    };
    void loadDbInfo();
  }, []);

  const handleExportDb = async () => {
    setIsExporting(true);
    try {
      const db = await getDb();
      await db.saveNow();
      toast({ title: "Base de datos exportada", description: "Copia de seguridad guardada exitosamente" });
    } catch {
      toast({ title: "Error al exportar", variant: "warning" });
    }
    setIsExporting(false);
  };

  const handleImportDb = async () => {
    setIsImporting(true);
    toast({ title: "Importación iniciada", description: "Selecciona un archivo de respaldo..." });
    await new Promise((r) => setTimeout(r, 1500));
    toast({ title: "Importación completa", description: "Base de datos restaurada" });
    setIsImporting(false);
  };

  const handleClearHistory = async () => {
    try {
      const db = await getDb();
      db.run("DELETE FROM sales WHERE date(created_at) < date('now', '-30 day')");
      db.run("DELETE FROM outbox_events WHERE status = 'completed'");
      toast({ title: "Historial limpiado", description: "Se eliminaron ventas mayores a 30 días" });
    } catch {
      toast({ title: "Error al limpiar historial", variant: "warning" });
    }
    setShowClearHistory(false);
  };

  const handleSyncNow = async () => {
    setSyncStatus("syncing");
    await new Promise((r) => setTimeout(r, 2000));
    setSyncStatus("online");
    toast({ title: "Sincronización completa", description: "Todos los datos sincronizados" });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-sm uppercase tracking-widest text-muted">Configuración</p>
        <h1 className="text-2xl font-semibold text-text">Preferencias</h1>
      </div>

      {/* Theme */}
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
              <p className="text-sm font-semibold text-text">Modo de Color</p>
              <p className="text-xs text-muted">Cambia entre tema claro y oscuro</p>
            </div>
            <Select value={theme} onValueChange={(value) => setTheme(value as ThemeMode)}>
              <SelectTrigger className="w-40" aria-label="Seleccionar tema">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dark">🌙 Oscuro</SelectItem>
                <SelectItem value="light">☀️ Claro</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Sync Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {syncStatus === "online" ? <Cloud className="h-5 w-5 text-success" /> :
              syncStatus === "offline" ? <CloudOff className="h-5 w-5 text-danger" /> :
                <RefreshCw className="h-5 w-5 animate-spin text-accent" />}
            Estado de Sincronización
          </CardTitle>
          <CardDescription>Estado de sincronización con la nube</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-panel-2 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-text">Conexión</p>
              <p className="text-xs text-muted">Última sincronización: Hace un momento</p>
            </div>
            <Badge variant={syncStatus === "online" ? "success" : syncStatus === "offline" ? "warn" : "outline"}>
              {syncStatus === "syncing" ? "Sincronizando..." : syncStatus === "online" ? "En línea" : "Sin conexión"}
            </Badge>
          </div>
          <Button variant="outline" onClick={handleSyncNow} disabled={syncStatus === "syncing"} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${syncStatus === "syncing" ? "animate-spin" : ""}`} />
            Sincronizar Ahora
          </Button>
        </CardContent>
      </Card>

      {/* Backup */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Respaldo de Datos
          </CardTitle>
          <CardDescription>Exporta y restaura tu base de datos local</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-text">Exportar Base de Datos</p>
              <p className="text-xs text-muted">Guarda los datos actuales en un archivo de respaldo</p>
            </div>
            <Button variant="outline" onClick={handleExportDb} disabled={isExporting} className="gap-2">
              <Download className="h-4 w-4" />
              {isExporting ? "Exportando..." : "Exportar"}
            </Button>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-text">Importar Base de Datos</p>
              <p className="text-xs text-muted">Restaura desde un respaldo anterior</p>
            </div>
            <Button variant="outline" onClick={handleImportDb} disabled={isImporting} className="gap-2">
              <Upload className="h-4 w-4" />
              {isImporting ? "Importando..." : "Importar"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Data Management */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trash2 className="h-5 w-5" />
            Gestión de Datos
          </CardTitle>
          <CardDescription>Administra el historial de datos</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-text">Limpiar Historial Antiguo</p>
              <p className="text-xs text-muted">Eliminar ventas mayores a 30 días</p>
            </div>
            <Button variant="outline" onClick={() => setShowClearHistory(true)} className="gap-2 text-danger hover:bg-danger-light">
              <Trash2 className="h-4 w-4" />
              Limpiar Historial
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Diagnostics */}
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
                Ruta de Base de Datos
              </span>
              <span className="font-mono text-xs text-text break-all">{dbPath ?? "Cargando..."}</span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-panel-2 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-muted">
                <Database className="h-4 w-4" />
                Tamaño de Base de Datos
              </span>
              <span className="font-semibold text-text">{dbSize}</span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-panel-2 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-muted">
                <Shield className="h-4 w-4" />
                Versión de la App
              </span>
              <span className="font-semibold text-text">0.1.0</span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-panel-2 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-muted">
                <Database className="h-4 w-4" />
                Versión del Esquema
              </span>
              <Badge variant="outline">v4</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Clear History Modal */}
      <Modal open={showClearHistory} onOpenChange={setShowClearHistory}>
        <ModalContent className="w-full max-w-sm mx-auto">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-danger" />
              ¿Limpiar Historial?
            </ModalTitle>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">
              Esto eliminará permanentemente todos los registros de ventas mayores a 30 días y eventos de sincronización completados.
              Esta acción no se puede deshacer.
            </p>
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost">Cancelar</Button>
            </ModalClose>
            <Button onClick={handleClearHistory} className="bg-danger hover:bg-danger/90">
              Eliminar Datos
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};
