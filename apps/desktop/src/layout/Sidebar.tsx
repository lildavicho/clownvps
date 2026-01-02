import { NavLink, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Boxes,
  ChevronLeft,
  Cloud,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Users,
  Shield,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useMemo, useState } from "react";

type NavItem = {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  desc: string;
  to: string;
  permission?: string;
  role?: string | string[];
};

const NAV_ITEMS: NavItem[] = [
  { icon: LayoutDashboard, label: "Panel", desc: "Vista general", to: "/dashboard" },
  { icon: Package, label: "Productos", desc: "Catalogo", to: "/products" },
  { icon: FolderTree, label: "Categorias", desc: "Grupos", to: "/categories" },
  { icon: Boxes, label: "Inventario", desc: "Stock", to: "/inventory", permission: "view_inventory" },
  { icon: ShoppingCart, label: "POS", desc: "Vender", to: "/pos", permission: "create_sales" },
  { icon: Receipt, label: "Ventas", desc: "Historial", to: "/sales", permission: "view_sales" },
  { icon: Receipt, label: "Pendientes", desc: "Aprobar", to: "/pending-sales", permission: "approve_pending_sales" },
  { icon: Users, label: "Clientes", desc: "Directorio", to: "/customers", permission: "view_customers" },
  { icon: BarChart3, label: "Reportes", desc: "Analiticas", to: "/reports", permission: "view_sales_reports" },
  { icon: Users, label: "Usuarios", desc: "RBAC", to: "/users", permission: "view_users" },
  { icon: Shield, label: "Super Admin", desc: "Tenants", to: "/admin", role: ["super_admin", "reseller_admin"] },
  { icon: Settings, label: "Ajustes", desc: "Config", to: "/settings" },
];

export const Sidebar = () => {
  const navigate = useNavigate();
  const { logout, user, hasPermission } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  const navItems = useMemo(() => {
    return NAV_ITEMS.filter((item) => {
      if (item.role) {
        if (!user) return false;
        return Array.isArray(item.role) ? item.role.includes(user.role) : user.role === item.role;
      }
      if (item.permission) return hasPermission(item.permission);
      return true;
    });
  }, [hasPermission, user?.role]);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <aside
      className={cn(
        "flex h-screen flex-col border-r border-border bg-panel transition-all duration-200",
        collapsed ? "w-16" : "w-56"
      )}
    >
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
          onClick={() => setCollapsed((v) => !v)}
          className="h-8 w-8 p-0"
          aria-label={collapsed ? "Expandir menu" : "Colapsar menu"}
        >
          <ChevronLeft className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")} />
        </Button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-4">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                isActive ? "bg-accent text-white" : "text-text hover:bg-panel-2"
              )
            }
          >
            <item.icon className="h-5 w-5 shrink-0" />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="font-medium">{item.label}</p>
                <p className="text-[10px] opacity-70">{item.desc}</p>
              </div>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-border p-3">
        {!collapsed && (
          <>
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-panel-2 px-3 py-2">
              <Cloud className="h-4 w-4 text-success" />
              <span className="text-xs text-muted">Tiempo real</span>
            </div>

            {user && (
              <div className="mb-3 rounded-lg bg-panel-2 px-3 py-2">
                <p className="text-xs font-medium text-text">{user.full_name || user.email}</p>
                <p className="text-[10px] text-muted">{user.role}</p>
              </div>
            )}
          </>
        )}

        <Button
          variant="ghost"
          onClick={handleLogout}
          className={cn("w-full justify-start gap-2 text-muted hover:text-danger", collapsed && "justify-center px-0")}
          aria-label="Cerrar sesion"
        >
          <LogOut className="h-4 w-4" />
          {!collapsed && <span>Cerrar sesion</span>}
        </Button>
      </div>
    </aside>
  );
};

export default Sidebar;
