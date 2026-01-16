import { useMemo, useState } from "react";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { Plus, Pencil, Trash2, Search } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Modal, ModalBody, ModalClose, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useOffline } from "@/hooks/useOffline";
import { api, type Customer, type CreateCustomerData } from "@/lib/api";
import { getCustomersCache } from "@/lib/db/localDB";

type CustomerFormState = {
  name: string;
  phone: string;
  email: string;
  address: string;
};

const customerSchema = z.object({
  name: z.string().min(1),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  address: z.string().max(500).optional(),
});

function emptyForm(): CustomerFormState {
  return { name: "", phone: "", email: "", address: "" };
}

function toOptional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function CustomersPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isOnline } = useOffline();

  const [search, setSearch] = useState<string>("");
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerFormState>(emptyForm());
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const querySearch = useMemo(() => search.trim(), [search]);

  const customersQuery = useQuery({
    queryKey: ["customers", querySearch, isOnline],
    queryFn: async (): Promise<Customer[]> => {
      if (!isOnline) {
        let cached: Customer[] = [];
        try {
          cached = getCustomersCache();
        } catch {
          cached = [];
        }

        const q = querySearch.toLowerCase();
        if (!q) return cached;

        return cached.filter((c) => {
          const haystack = `${c.name} ${c.phone ?? ""} ${c.email ?? ""} ${c.address ?? ""}`.toLowerCase();
          return haystack.includes(q);
        });
      }

      const response = await api.customers.list({
        search: querySearch || undefined,
        limit: 200,
        offset: 0,
      });
      return response.data ?? [];
    },
    refetchOnWindowFocus: false,
  });

  const openCreate = () => {
    if (!isOnline) {
      toast({
        title: "Sin conexión",
        description: "No se pueden crear clientes sin conexión. Vuelve a intentarlo cuando haya internet.",
        variant: "warning",
      });
      return;
    }
    setEditing(null);
    setForm(emptyForm());
    setIsModalOpen(true);
  };

  const openEdit = (customer: Customer) => {
    if (!isOnline) {
      toast({
        title: "Sin conexión",
        description: "No se pueden editar clientes sin conexión. Vuelve a intentarlo cuando haya internet.",
        variant: "warning",
      });
      return;
    }
    setEditing(customer);
    setForm({
      name: customer.name,
      phone: customer.phone ?? "",
      email: customer.email ?? "",
      address: customer.address ?? "",
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditing(null);
    setForm(emptyForm());
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isOnline) {
      toast({
        title: "Sin conexión",
        description: "No se pueden guardar cambios sin conexión. Vuelve a intentarlo cuando haya internet.",
        variant: "warning",
      });
      return;
    }
    const parsed = customerSchema.safeParse({
      name: form.name.trim(),
      phone: toOptional(form.phone),
      email: toOptional(form.email),
      address: toOptional(form.address),
    });

    if (!parsed.success) {
      toast({
        title: "Error",
        description: "Revisa los campos del cliente.",
        variant: "warning",
      });
      return;
    }

    setIsSaving(true);
    try {
      const payload: CreateCustomerData = {
        name: parsed.data.name,
        ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
        ...(parsed.data.email ? { email: parsed.data.email } : {}),
        ...(parsed.data.address ? { address: parsed.data.address } : {}),
      };

      if (editing) {
        await api.customers.update(editing.id, payload);
        toast({ title: "Cliente actualizado", description: "Cambios guardados." });
      } else {
        await api.customers.create(payload);
        toast({ title: "Cliente creado", description: "Se registro el cliente." });
      }

      closeModal();
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({
        title: "No se pudo guardar",
        description: message,
        variant: "warning",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (customer: Customer) => {
    if (!isOnline) {
      toast({
        title: "Sin conexión",
        description: "No se pueden eliminar clientes sin conexión. Vuelve a intentarlo cuando haya internet.",
        variant: "warning",
      });
      return;
    }
    const ok = window.confirm(`Eliminar cliente "${customer.name}"? Esta accion no se puede deshacer.`);
    if (!ok) return;

    try {
      await api.customers.delete(customer.id);
      toast({ title: "Cliente eliminado", description: "Se elimino el cliente." });
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({
        title: "No se pudo eliminar",
        description: message,
        variant: "warning",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text">Clientes</h1>
          <p className="text-sm text-muted">Directorio de clientes por tenant.</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Agregar cliente
        </Button>
      </div>

      {!isOnline ? (
        <div className="rounded-xl border border-border/60 bg-panel px-4 py-3 text-sm text-muted">
          Sin conexión: mostrando datos del cache local (pueden estar desactualizados).
        </div>
      ) : null}

      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Listado</CardTitle>
            <CardDescription>Busqueda por nombre, telefono o email.</CardDescription>
          </div>
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar..."
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent>
          {customersQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando...</div>
          ) : customersQuery.isError ? (
            <EmptyState
              title="No se pudieron cargar clientes"
              description={customersQuery.error instanceof Error ? customersQuery.error.message : "Error desconocido"}
              action={
                <Button variant="outline" onClick={() => void customersQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : (customersQuery.data?.length ?? 0) === 0 ? (
            <EmptyState title="Sin clientes" description="Agrega tu primer cliente para empezar." />
          ) : (
            <div className="rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Telefono</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Direccion</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customersQuery.data?.map((customer) => (
                    <TableRow key={customer.id}>
                      <TableCell className="font-medium">{customer.name}</TableCell>
                      <TableCell className="text-muted">{customer.phone ?? "-"}</TableCell>
                      <TableCell className="text-muted">{customer.email ?? "-"}</TableCell>
                      <TableCell className="text-muted">
                        <span className="block max-w-[420px] truncate">{customer.address ?? "-"}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" className="gap-2" onClick={() => openEdit(customer)}>
                            <Pencil className="h-4 w-4" />
                            Editar
                          </Button>
                          <Button variant="ghost" size="sm" className="gap-2 text-danger" onClick={() => void handleDelete(customer)}>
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
            <ModalTitle>{editing ? "Editar cliente" : "Agregar cliente"}</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted">Nombre *</label>
                <Input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required disabled={isSaving} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted">Telefono</label>
                  <Input value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} disabled={isSaving} />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted">Email</label>
                  <Input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} disabled={isSaving} />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted">Direccion</label>
                <Input value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} disabled={isSaving} />
              </div>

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

export default CustomersPage;
