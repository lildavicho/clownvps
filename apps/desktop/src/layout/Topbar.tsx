import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useThemeStore } from "@/store/themeStore";
import { Search } from "@/components/icons";

export const Topbar = () => {
  const theme = useThemeStore((state) => state.theme);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);

  return (
    <header className="flex items-center justify-between border-b border-border/70 bg-panel/80 px-6 py-4 backdrop-blur">
      <div className="flex items-center gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Clown VPS</p>
          <p className="text-lg font-semibold text-text">Sistema de Ventas</p>
        </div>
        <div className="hidden lg:block relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            placeholder="Buscar producto, pedido o cliente..."
            className="w-[280px] bg-panel-2/70 pl-9"
            aria-label="Buscar"
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Badge variant="outline">Tiempo Real</Badge>
        <Badge variant="success">En Línea</Badge>
        <Button variant="ghost" size="sm" onClick={toggleTheme}>
          {theme === "dark" ? "Modo Claro" : "Modo Oscuro"}
        </Button>
        <Button size="sm">Nueva Venta</Button>
      </div>
    </header>
  );
};
