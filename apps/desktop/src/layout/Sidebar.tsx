import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Boxes,
  ShoppingCart,
  Receipt,
  BarChart3,
  Settings,
  LogOut,
  Cloud,
  CloudOff,
  ChevronLeft,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { useState } from "react";

const navItems = [
  { icon: LayoutDashboard, label: "Panel", desc: "Vista general", to: "/dashboard" },
  { icon: Package, label: "Productos", desc: "Catálogo", to: "/products" },
  { icon: FolderTree, label: "Categorías", desc: "Grupos", to: "/categories" },
  { icon: Boxes, label: "Inventario", desc: "Stock", to: "/inventory" },
  { icon: ShoppingCart, label: "POS", desc: "Vender", to: "/pos" },
  { icon: Receipt, label: "Ventas", desc: "Historial", to: "/sales" },
  { icon: BarChart3, label: "Reportes", desc: "Analíticas", to: "/reports" },
  { icon: Settings, label: "Ajustes", desc: "Config", to: "/settings" },
];

export const Sidebar = () => {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const user = useAuthStore((s) => s.user);
  const [collapsed, setCollapsed] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <aside
      className={cn(
        "flex h-screen flex-col border-r border-border bg-panel transition-all duration-200",
        collapsed ? "w-16" : "w-56"
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-4">
        {!collapsed && (
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted">CLOWN VPS</p>
            <p className="text-sm font-semibold text-text">Sistema de Ventas</p>
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCollapsed(!collapsed)}
          className="h-8 w-8 p-0"
          aria-label={collapsed ? "Expandir menú" : "Colapsar menú"}
        >
          <ChevronLeft className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")} />
        </Button>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-4">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                isActive
                  ? "bg-accent text-white"
                  : "text-text hover:bg-panel-2"
              )
            }
          >
            <item.icon className="h-5 w-5 shrink-0" />
            {!collapsed && (
              <div className="flex-1 min-w-0">
                <p className="font-medium">{item.label}</p>
                <p className="text-[10px] opacity-70">{item.desc}</p>
              </div>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-border p-3">
        {!collapsed && (
          <>
            {/* Sync Status */}
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-panel-2 px-3 py-2">
              <Cloud className="h-4 w-4 text-success" />
              <span className="text-xs text-muted">Sincronizado</span>
            </div>

            {/* User Info */}
            {user && (
              <div className="mb-3 rounded-lg bg-panel-2 px-3 py-2">
                <p className="text-xs font-medium text-text">
                  {user.name || user.email.split("@")[0] || "Usuario"}
                </p>
                <p className="text-[10px] text-muted capitalize">{user.role}</p>
              </div>
            )}
          </>
        )}

        <Button
          variant="ghost"
          onClick={handleLogout}
          className={cn(
            "w-full justify-start gap-2 text-muted hover:text-danger",
            collapsed && "justify-center px-0"
          )}
          aria-label="Cerrar sesión"
        >
          <LogOut className="h-4 w-4" />
          {!collapsed && <span>Cerrar sesión</span>}
        </Button>
      </div>
    </aside>
  );
};

export const AppShell = () => {
  return (
    <div className="flex h-screen overflow-hidden bg-bg">
      <Sidebar />
      <main className="flex-1 overflow-y-auto p-6">
        <Outlet />
      </main>
    </div>
  );
};

export default AppShell;
