import { type ReactNode, useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { useAuth } from "@/contexts/AuthContext";

type ProtectedRouteProps = {
  children: ReactNode;
  permission?: string | string[];
};

type DecodedJwtPayload = {
  exp?: number;
  [key: string]: unknown;
};

function decodeJwtPayload(token: string): DecodedJwtPayload | null {
  const parts = token.split(".");
  if (parts.length < 2) return null;
  const payload = parts[1];
  if (!payload) return null;

  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = window.atob(padded);
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as DecodedJwtPayload;
  } catch {
    return null;
  }
}

function isTokenExpired(token: string): boolean {
  const payload = decodeJwtPayload(token);
  const exp = payload?.exp;
  if (typeof exp !== "number") return false;
  return Date.now() >= exp * 1000;
}

export const ProtectedRoute = ({ children, permission }: ProtectedRouteProps) => {
  const location = useLocation();
  const { token, isAuthenticated, logout, hasPermission } = useAuth();

  useEffect(() => {
    if (!token) return;
    if (!isTokenExpired(token)) return;
    logout();
  }, [logout, token]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (permission) {
    const required = Array.isArray(permission) ? permission : [permission];
    const ok = required.length === 0 || required.some((p) => hasPermission(p));
    if (!ok) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="w-full max-w-md rounded-2xl border border-border bg-panel p-6 text-center">
            <p className="text-sm uppercase tracking-widest text-muted">Acceso denegado</p>
            <h1 className="mt-2 text-xl font-semibold text-text">No tienes permisos para ver esta pantalla</h1>
            <p className="mt-2 text-sm text-muted">Si necesitas acceso, contacta al administrador.</p>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
};

export default ProtectedRoute;

