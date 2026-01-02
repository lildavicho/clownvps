import { useMemo, useState } from "react";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { Plus, Pencil, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Modal, ModalBody, ModalClose, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api, type CreateTenantUserData, type TenantUser } from "@/lib/api";

type UserFormState = {
  full_name: string;
  email: string;
  password: string;
  role: string;
  branch_id: string;
  is_active: boolean;
};

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  full_name: z.string().min(1).optional(),
  role: z.string().min(1),
  branch_id: z.string().uuid().optional(),
});

const updateUserSchema = z.object({
  full_name: z.string().min(1).optional(),
  is_active: z.boolean().optional(),
  role: z.string().min(1).optional(),
});

function emptyCreateForm(): UserFormState {
  return {
    full_name: "",
    email: "",
    password: "",
    role: "cashier",
    branch_id: "",
    is_active: true,
  };
}

function toOptional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function UsersPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<TenantUser | null>(null);
  const [form, setForm] = useState<UserFormState>(emptyCreateForm());
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: async (): Promise<TenantUser[]> => {
      const response = await api.users.list();
      return response.data ?? [];
    },
    refetchOnWindowFocus: false,
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyCreateForm());
    setIsModalOpen(true);
  };

  const openEdit = (user: TenantUser) => {
    setEditing(user);
    setForm({
      full_name: user.full_name ?? "",
      email: user.email,
      password: "",
      role: user.role,
      branch_id: user.branch_id ?? "",
      is_active: user.is_active,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditing(null);
    setForm(emptyCreateForm());
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      if (!editing) {
        const parsed = createUserSchema.safeParse({
          email: form.email.trim(),
          password: form.password,
          full_name: toOptional(form.full_name),
          role: form.role.trim(),
          branch_id: toOptional(form.branch_id),
        });
        if (!parsed.success) {
          toast({ title: "Error", description: "Revisa los campos del usuario.", variant: "warning" });
          return;
        }

        const payload: CreateTenantUserData = {
          email: parsed.data.email,
          password: parsed.data.password,
          ...(parsed.data.full_name ? { full_name: parsed.data.full_name } : {}),
          role: parsed.data.role,
          ...(parsed.data.branch_id ? { branch_id: parsed.data.branch_id } : {}),
        };

        await api.users.create(payload);
        toast({ title: "Usuario creado", description: "Se registro el usuario." });
      } else {
        const parsed = updateUserSchema.safeParse({
          full_name: toOptional(form.full_name),
          is_active: form.is_active,
          role: toOptional(form.role),
        });
        if (!parsed.success) {
          toast({ title: "Error", description: "Revisa los campos del usuario.", variant: "warning" });
          return;
        }

        await api.users.update(editing.id, {
          ...(parsed.data.full_name !== undefined ? { full_name: parsed.data.full_name } : {}),
          ...(parsed.data.is_active !== undefined ? { is_active: parsed.data.is_active } : {}),
        });

        if (parsed.data.role && parsed.data.role !== editing.role) {
          await api.users.updateRole(editing.id, parsed.data.role);
        }

        toast({ title: "Usuario actualizado", description: "Cambios guardados." });
      }

      closeModal();
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "No se pudo guardar", description: message, variant: "warning" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (user: TenantUser) => {
    const ok = window.confirm(`Eliminar usuario "${user.full_name ?? user.email}"? Esta accion no se puede deshacer.`);
    if (!ok) return;
    try {
      await api.users.delete(user.id);
      toast({ title: "Usuario eliminado", description: "Se elimino el usuario." });
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "No se pudo eliminar", description: message, variant: "warning" });
    }
  };

  const modalTitle = useMemo(() => (editing ? "Editar usuario" : "Crear usuario"), [editing]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text">Usuarios</h1>
          <p className="text-sm text-muted">Gestion de usuarios por tenant (RBAC).</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Agregar usuario
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Listado</CardTitle>
          <CardDescription>Usuarios con acceso al tenant actual.</CardDescription>
        </CardHeader>
        <CardContent>
          {usersQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando...</div>
          ) : usersQuery.isError ? (
            <EmptyState
              title="No se pudieron cargar usuarios"
              description={usersQuery.error instanceof Error ? usersQuery.error.message : "Error desconocido"}
              action={
                <Button variant="outline" onClick={() => void usersQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : (usersQuery.data?.length ?? 0) === 0 ? (
            <EmptyState title="Sin usuarios" description="Crea tu primer usuario para empezar." />
          ) : (
            <div className="rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Rol</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usersQuery.data?.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.full_name ?? "-"}</TableCell>
                      <TableCell className="text-muted">{u.email}</TableCell>
                      <TableCell className="text-muted">{u.role}</TableCell>
                      <TableCell className="text-muted">{u.is_active ? "Activo" : "Inactivo"}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" className="gap-2" onClick={() => openEdit(u)}>
                            <Pencil className="h-4 w-4" />
                            Editar
                          </Button>
                          <Button variant="ghost" size="sm" className="gap-2 text-danger" onClick={() => void handleDelete(u)}>
                            <Trash2 className="h-4 w-4" />
                            Eliminar
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={isModalOpen} onOpenChange={setIsModalOpen}>
        <ModalContent className="w-full max-w-xl mx-auto">
          <ModalHeader>
            <ModalTitle>{modalTitle}</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted">Nombre</label>
                <Input value={form.full_name} onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))} disabled={isSaving} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted">Email *</label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    disabled={isSaving || Boolean(editing)}
                    required
                  />
                </div>
                {!editing && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted">Contrasena *</label>
                    <Input
                      type="password"
                      value={form.password}
                      onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                      disabled={isSaving}
                      required
                      minLength={6}
                      placeholder="********"
                    />
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted">Rol *</label>
                  <Input value={form.role} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))} disabled={isSaving} required />
                  <p className="text-xs text-muted">Ej: tenant_admin, cashier, manager, seller...</p>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted">Branch ID (opcional)</label>
                  <Input value={form.branch_id} onChange={(e) => setForm((p) => ({ ...p, branch_id: e.target.value }))} disabled={isSaving || Boolean(editing)} />
                </div>
              </div>

              {editing && (
                <label className="flex items-center gap-2 text-sm text-muted">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                    disabled={isSaving}
                    className="h-4 w-4 rounded border-border bg-panel-2 text-accent"
                  />
                  Usuario activo
                </label>
              )}

              <ModalFooter>
                <ModalClose asChild>
                  <Button type="button" variant="ghost" disabled={isSaving}>
                    Cancelar
                  </Button>
                </ModalClose>
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? "Guardando..." : "Guardar"}
                </Button>
              </ModalFooter>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}

export default UsersPage;
