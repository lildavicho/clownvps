import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { z } from "zod";

import { api, ApiRequestError, type AuthLoginResponse } from "@/lib/api";

export type AuthUser = {
  id: string;
  email: string;
  full_name?: string | null;
  tenant_id: string;
  branch_id?: string | null;
  role: string;
  permissions: string[];
};

type AuthContextValue = {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, options?: { remember?: boolean; tenantId?: string; branchId?: string }) => Promise<void>;
  logout: () => void;
  hasPermission: (permission: string) => boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_TOKEN_KEY = "auth_token";
const STORAGE_USER_KEY = "user_data";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

function readStorageItem(key: string): string | null {
  try {
    const fromLocal = window.localStorage.getItem(key);
    if (fromLocal) return fromLocal;
    const fromSession = window.sessionStorage.getItem(key);
    return fromSession;
  } catch {
    return null;
  }
}

function writeAuthStorage(remember: boolean, token: string, user: AuthUser): void {
  try {
    const storage = remember ? window.localStorage : window.sessionStorage;
    const other = remember ? window.sessionStorage : window.localStorage;
    storage.setItem(STORAGE_TOKEN_KEY, token);
    storage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
    other.removeItem(STORAGE_TOKEN_KEY);
    other.removeItem(STORAGE_USER_KEY);
  } catch {
    // ignore
  }
}

function clearAuthStorage(): void {
  try {
    window.localStorage.removeItem(STORAGE_TOKEN_KEY);
    window.localStorage.removeItem(STORAGE_USER_KEY);
    window.sessionStorage.removeItem(STORAGE_TOKEN_KEY);
    window.sessionStorage.removeItem(STORAGE_USER_KEY);
  } catch {
    // ignore
  }
}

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

function parseStoredUser(raw: string | null): AuthUser | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;

    const obj = parsed as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id : null;
    const email = typeof obj.email === "string" ? obj.email : null;
    const tenant_id = typeof obj.tenant_id === "string" ? obj.tenant_id : null;
    const role = typeof obj.role === "string" ? obj.role : null;
    if (!id || !email || !tenant_id || !role) return null;

    const full_name = typeof obj.full_name === "string" ? obj.full_name : obj.full_name === null ? null : undefined;
    const branch_id = typeof obj.branch_id === "string" ? obj.branch_id : obj.branch_id === null ? null : undefined;
    const permissionsRaw = obj.permissions;
    const permissions =
      Array.isArray(permissionsRaw) && permissionsRaw.every((p) => typeof p === "string")
        ? (permissionsRaw as string[])
        : [];

    return { id, email, tenant_id, role, full_name, branch_id, permissions };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }): ReactNode {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const logout = useCallback((): void => {
    clearAuthStorage();
    setToken(null);
    setUser(null);
  }, []);

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!user) return false;
      if (user.permissions.includes("*")) return true;
      return user.permissions.includes(permission);
    },
    [user]
  );

  const login = useCallback(
    async (email: string, password: string, options?: { remember?: boolean; tenantId?: string; branchId?: string }): Promise<void> => {
      const validated = LoginSchema.parse({ email, password });
      const remember = options?.remember ?? true;

      console.log("[Auth] Attempting login...", validated.email);
      console.log("[Auth] API URL:", import.meta.env.VITE_API_URL || "http://localhost:3000");

      setIsLoading(true);
      try {
        const response: AuthLoginResponse = await api.auth.login({
          email: validated.email,
          password: validated.password,
          tenant_id: options?.tenantId,
          branch_id: options?.branchId,
        });

        if (!response.success) {
          throw new Error(response.error || "No se pudo iniciar sesion");
        }

        const userToStore: AuthUser = {
          ...response.user,
          permissions: Array.isArray(response.user.permissions) ? response.user.permissions : [],
        };
        await window.electronAPI?.setTenantId?.(userToStore.tenant_id).catch(() => null);
        writeAuthStorage(remember, response.token, userToStore);
        setToken(response.token);
        setUser(userToStore);
        console.log("[Auth] Login successful");
      } catch (error) {
        console.error("[Auth] Login failed:", error);
        throw error;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const storedToken = readStorageItem(STORAGE_TOKEN_KEY);
    const storedUser = parseStoredUser(readStorageItem(STORAGE_USER_KEY));

    if (storedToken && isTokenExpired(storedToken)) {
      clearAuthStorage();
      setToken(null);
      setUser(null);
      setIsLoading(false);
      return;
    }

    setToken(storedToken);
    setUser(storedUser);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      logout();
    };
    window.addEventListener("auth:unauthorized", onUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", onUnauthorized);
  }, [logout]);

  const value: AuthContextValue = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isLoading,
      login,
      logout,
      hasPermission,
    }),
    [hasPermission, isLoading, login, logout, token, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export { ApiRequestError };
