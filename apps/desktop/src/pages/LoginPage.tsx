import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Loader2, Lock, LogIn, Mail } from "@/components/icons";
import { useAuth } from "@/contexts/AuthContext";
import { ApiRequestError } from "@/lib/api";

const FormSchema = z.object({
  email: z.string().email("Ingresa un email valido"),
  password: z.string().min(6, "La contrasena debe tener al menos 6 caracteres"),
});

type TenantOption = {
  tenant_id: string;
  role: string;
  branch_id: string | null;
};

function extractTenantOptions(data: unknown): TenantOption[] | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  const tenantsRaw = obj.tenants;
  if (!Array.isArray(tenantsRaw)) return null;
  const parsed: TenantOption[] = [];
  for (const item of tenantsRaw) {
    if (!item || typeof item !== "object") return null;
    const o = item as Record<string, unknown>;
    if (typeof o.tenant_id !== "string" || typeof o.role !== "string") return null;
    const branch_id = typeof o.branch_id === "string" ? o.branch_id : o.branch_id === null ? null : null;
    parsed.push({ tenant_id: o.tenant_id, role: o.role, branch_id });
  }
  return parsed;
}

export const LoginPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { login, isAuthenticated, isLoading } = useAuth();

  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [remember, setRemember] = useState<boolean>(true);
  const [tenantId, setTenantId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [tenantOptions, setTenantOptions] = useState<TenantOption[] | null>(null);

  const canSubmit = useMemo(() => {
    if (!email.trim() || !password) return false;
    if (tenantOptions && !tenantId) return false;
    return true;
  }, [email, password, tenantId, tenantOptions]);

  useEffect(() => {
    if (!isAuthenticated) return;
    navigate("/dashboard", { replace: true });
  }, [isAuthenticated, navigate]);

  const handleForgotPassword = () => {
    toast({
      title: "Olvidaste tu contrasena?",
      description: "Contacta al administrador para restablecerla.",
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    try {
      const validated = FormSchema.parse({ email, password });
      const selected = tenantOptions ? tenantId || undefined : undefined;
      const option = selected ? tenantOptions?.find((t) => t.tenant_id === selected) : null;

      await login(validated.email, validated.password, {
        remember,
        tenantId: selected,
        branchId: option?.branch_id ?? undefined,
      });

      navigate("/dashboard", { replace: true });
    } catch (e: unknown) {
      if (e instanceof z.ZodError) {
        setError(e.issues[0]?.message ?? "Revisa los campos");
        return;
      }

      if (e instanceof ApiRequestError) {
        const options = extractTenantOptions(e.data);
        if (options && options.length > 0) {
          setTenantOptions(options);
          setTenantId(options[0]?.tenant_id ?? "");
          setError("Selecciona el tenant para continuar");
          return;
        }

        setError(e.message);
        return;
      }

      const message = e instanceof Error ? e.message : "Error inesperado";
      setError(message);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-bg">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_circle_at_20%_20%,rgba(59,130,246,0.18),transparent_55%),radial-gradient(800px_circle_at_80%_30%,rgba(34,197,94,0.16),transparent_50%),radial-gradient(700px_circle_at_50%_90%,rgba(168,85,247,0.10),transparent_55%)]" />

      <div className="relative grid min-h-screen place-items-center p-4">
        <Card className="w-full max-w-md border-border/70 bg-panel/80 backdrop-blur">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent text-2xl font-bold text-white shadow-md">
              CV
            </div>
            <CardTitle className="text-xl">ClownVPS</CardTitle>
            <CardDescription>Inicia sesion para continuar</CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(ev) => setEmail(ev.target.value)}
                    placeholder="admin@clownvps.com"
                    required
                    autoComplete="email"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Contrasena
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(ev) => setPassword(ev.target.value)}
                    placeholder="********"
                    required
                    minLength={6}
                    autoComplete="current-password"
                    className="pl-9"
                  />
                </div>
              </div>

              {tenantOptions && (
                <div className="space-y-2">
                  <label htmlFor="tenant" className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Tenant
                  </label>
                  <select
                    id="tenant"
                    value={tenantId}
                    onChange={(ev) => setTenantId(ev.target.value)}
                    className="h-10 w-full rounded-lg border border-border bg-panel-2 px-3 text-sm text-text outline-none focus:ring-2 focus:ring-accent"
                  >
                    {tenantOptions.map((t) => (
                      <option key={t.tenant_id} value={t.tenant_id}>
                        {t.tenant_id} ({t.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm text-muted">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(ev) => setRemember(ev.target.checked)}
                    className="h-4 w-4 rounded border-border bg-panel-2 text-accent"
                  />
                  Recordar sesion
                </label>
                <button type="button" onClick={handleForgotPassword} className="text-sm text-accent hover:underline">
                  Olvidaste tu contrasena?
                </button>
              </div>

              {error && (
                <div className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger" role="alert">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full gap-2" disabled={!canSubmit || isLoading}>
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Iniciando...
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    Iniciar sesion
                  </>
                )}
              </Button>

              <p className="pt-2 text-center text-xs text-muted">
                ClownVPS Desktop - {import.meta.env.VITE_APP_VERSION ?? "dev"}
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default LoginPage;
