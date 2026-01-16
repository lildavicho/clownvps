import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { FolderTree, Package, Pencil, Plus, Search, Trash2 } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal, ModalBody, ModalClose, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useOffline } from "@/hooks/useOffline";
import { api, type Category } from "@/lib/api";
import { getCategoriesCache } from "@/lib/db/localDB";

const CATEGORY_COLORS = [
  { bg: "bg-emerald-500/20", ring: "ring-emerald-500" },
  { bg: "bg-sky-500/20", ring: "ring-sky-500" },
  { bg: "bg-violet-500/20", ring: "ring-violet-500" },
  { bg: "bg-amber-500/20", ring: "ring-amber-500" },
  { bg: "bg-red-500/20", ring: "ring-red-500" },
  { bg: "bg-pink-500/20", ring: "ring-pink-500" },
  { bg: "bg-cyan-500/20", ring: "ring-cyan-500" },
  { bg: "bg-lime-500/20", ring: "ring-lime-500" },
  { bg: "bg-indigo-500/20", ring: "ring-indigo-500" },
  { bg: "bg-teal-500/20", ring: "ring-teal-500" },
];

function toOptional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export const CategoriesPage = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isOnline } = useOffline();

  const [search, setSearch] = useState<string>("");
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [formName, setFormName] = useState<string>("");
  const [formDesc, setFormDesc] = useState<string>("");
  const [formColorIndex, setFormColorIndex] = useState<number>(0);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const categoriesQuery = useQuery({
    queryKey: ["categories", isOnline],
    queryFn: async (): Promise<Category[]> => {
      if (!isOnline) {
        try {
          return getCategoriesCache();
        } catch {
          return [];
        }
      }

      const response = await api.categories.list();
      return response.data ?? [];
    },
    refetchOnWindowFocus: false,
  });

  const categories = categoriesQuery.data ?? [];

  const filteredCategories = useMemo(() => {
    if (!search.trim()) return categories;
    const q = search.toLowerCase();
    return categories.filter((c) => c.name.toLowerCase().includes(q) || (c.description ?? "").toLowerCase().includes(q));
  }, [categories, search]);

  const totalProducts = useMemo(() => categories.reduce((sum, c) => sum + (c.product_count ?? 0), 0), [categories]);

  const openCreate = () => {
    if (!isOnline) {
      toast({
        title: "Sin conexión",
        description: "No se pueden crear categorías sin conexión. Vuelve a intentarlo cuando haya internet.",
        variant: "warning",
      });
      return;
    }
    setFormName("");
    setFormDesc("");
    setFormColorIndex(Math.floor(Math.random() * CATEGORY_COLORS.length));
    setEditing(null);
    setIsCreateOpen(true);
  };

  const openEdit = (category: Category) => {
    if (!isOnline) {
      toast({
        title: "Sin conexión",
        description: "No se pueden editar categorías sin conexión. Vuelve a intentarlo cuando haya internet.",
        variant: "warning",
      });
      return;
    }
    setFormName(category.name);
    setFormDesc(category.description ?? "");
    setFormColorIndex(category.color_index ?? 0);
    setEditing(category);
  };

  const closeCreate = () => {
    setIsCreateOpen(false);
    setFormName("");
    setFormDesc("");
    setFormColorIndex(0);
  };

  const handleCreate = async () => {
    if (!isOnline) {
      toast({
        title: "Sin conexión",
        description: "No se pueden crear categorías sin conexión. Vuelve a intentarlo cuando haya internet.",
        variant: "warning",
      });
      return;
    }
    if (!formName.trim()) {
      toast({ title: "Nombre requerido", description: "Escribe un nombre para la categoría.", variant: "warning" });
      return;
    }

    setIsSaving(true);
    try {
      await api.categories.create({
        name: formName.trim(),
        ...(toOptional(formDesc) ? { description: toOptional(formDesc) } : {}),
        color_index: formColorIndex,
      });
      toast({ title: "Categoría creada", description: formName.trim() });
      closeCreate();
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "No se pudo crear", description: message, variant: "warning" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!editing) return;
    if (!isOnline) {
      toast({
        title: "Sin conexión",
        description: "No se pueden guardar cambios sin conexión. Vuelve a intentarlo cuando haya internet.",
        variant: "warning",
      });
      return;
    }
    if (!formName.trim()) {
      toast({ title: "Nombre requerido", description: "Escribe un nombre para la categoría.", variant: "warning" });
      return;
    }

    setIsSaving(true);
    try {
      await api.categories.update(editing.id, {
        name: formName.trim(),
        ...(toOptional(formDesc) ? { description: toOptional(formDesc) } : { description: "" }),
        color_index: formColorIndex,
      });
      toast({ title: "Categoría actualizada", description: formName.trim() });
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "No se pudo actualizar", description: message, variant: "warning" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    if (!isOnline) {
      toast({
        title: "Sin conexión",
        description: "No se pueden eliminar categorías sin conexión. Vuelve a intentarlo cuando haya internet.",
        variant: "warning",
      });
      return;
    }
    setIsSaving(true);
    try {
      await api.categories.delete(deleteId);
      toast({ title: "Categoría eliminada" });
      setDeleteId(null);
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast({ title: "No se pudo eliminar", description: message, variant: "warning" });
    } finally {
      setIsSaving(false);
    }
  };

  const ColorPicker = ({ selected, onSelect }: { selected: number; onSelect: (i: number) => void }) => (
    <div className="flex flex-wrap gap-2">
      {CATEGORY_COLORS.map((color, index) => (
        <button
          key={index}
          type="button"
          onClick={() => onSelect(index)}
          className={`h-7 w-7 rounded-lg ${color.bg} ring-2 ${selected === index ? color.ring : "ring-transparent"} transition`}
          aria-label={`Color ${index + 1}`}
        />
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text">Categorías</h1>
          <p className="text-sm text-muted">Grupos para organizar productos.</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Agregar Categoría
        </Button>
      </div>

      {!isOnline ? (
        <div className="rounded-xl border border-border/60 bg-panel px-4 py-3 text-sm text-muted">
          Sin conexión: mostrando datos del cache local (pueden estar desactualizados).
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <FolderTree className="h-4 w-4" />
              Total Categorías
            </CardDescription>
            <CardTitle>{categories.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <Package className="h-4 w-4" />
              Total Productos
            </CardDescription>
            <CardTitle>{totalProducts}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Todas las Categorías</CardTitle>
              <CardDescription>Administra los grupos de productos</CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar..."
                className="pl-9"
                aria-label="Buscar categorías"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {categoriesQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando…</div>
          ) : categoriesQuery.isError ? (
            <EmptyState
              title="No se pudieron cargar categorías"
              description={categoriesQuery.error instanceof Error ? categoriesQuery.error.message : "Error desconocido"}
              action={
                <Button variant="outline" onClick={() => void categoriesQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : filteredCategories.length === 0 ? (
            <EmptyState
              title="Sin categorías"
              description="Crea tu primera categoría para organizar productos."
              icon={<FolderTree className="h-6 w-6" />}
              action={
                <Button onClick={openCreate} variant="outline" size="sm">
                  <Plus className="mr-2 h-4 w-4" />
                  Agregar Categoría
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Categoría</TableHead>
                    <TableHead>Descripción</TableHead>
                    <TableHead className="text-center">Productos</TableHead>
                    <TableHead className="text-center">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCategories.map((cat) => {
                    const colorClass = CATEGORY_COLORS[cat.color_index] ?? CATEGORY_COLORS[0]!;
                    return (
                      <TableRow key={cat.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className={`h-8 w-8 rounded-lg ${colorClass.bg}`} />
                            <span className="font-medium text-text">{cat.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted">{cat.description ?? ""}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline">{cat.product_count ?? 0}</Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEdit(cat)}
                              className="h-8 w-8 p-0"
                              aria-label={`Editar ${cat.name}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeleteId(cat.id)}
                              className="h-8 w-8 p-0 text-danger hover:bg-danger-light"
                              aria-label={`Eliminar ${cat.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <ModalContent className="w-full max-w-md mx-auto">
          <ModalHeader>
            <ModalTitle>Nueva Categoría</ModalTitle>
          </ModalHeader>
          <ModalBody className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="create-cat-name" className="text-xs font-semibold uppercase tracking-wider text-muted">
                Nombre *
              </label>
              <Input
                id="create-cat-name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Nombre de la categoría"
                autoFocus
                disabled={isSaving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="create-cat-desc" className="text-xs font-semibold uppercase tracking-wider text-muted">
                Descripción
              </label>
              <Input
                id="create-cat-desc"
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="Descripción opcional"
                disabled={isSaving}
              />
            </div>
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Color</span>
              <ColorPicker selected={formColorIndex} onSelect={setFormColorIndex} />
            </div>
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost" disabled={isSaving}>
                Cancelar
              </Button>
            </ModalClose>
            <Button onClick={() => void handleCreate()} disabled={isSaving}>
              Crear
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <ModalContent className="w-full max-w-md mx-auto">
          <ModalHeader>
            <ModalTitle>Editar Categoría</ModalTitle>
          </ModalHeader>
          <ModalBody className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="edit-cat-name" className="text-xs font-semibold uppercase tracking-wider text-muted">
                Nombre *
              </label>
              <Input
                id="edit-cat-name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Nombre de la categoría"
                disabled={isSaving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="edit-cat-desc" className="text-xs font-semibold uppercase tracking-wider text-muted">
                Descripción
              </label>
              <Input
                id="edit-cat-desc"
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="Descripción opcional"
                disabled={isSaving}
              />
            </div>
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">Color</span>
              <ColorPicker selected={formColorIndex} onSelect={setFormColorIndex} />
            </div>
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost" disabled={isSaving}>
                Cancelar
              </Button>
            </ModalClose>
            <Button onClick={() => void handleUpdate()} disabled={isSaving || !editing}>
              Guardar
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal open={Boolean(deleteId)} onOpenChange={(open) => !open && setDeleteId(null)}>
        <ModalContent className="w-full max-w-sm mx-auto">
          <ModalHeader>
            <ModalTitle>¿Eliminar Categoría?</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">
              Esta acción no se puede deshacer. Los productos de esta categoría quedarán sin clasificar.
            </p>
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="ghost" disabled={isSaving}>
                Cancelar
              </Button>
            </ModalClose>
            <Button onClick={() => void handleDelete()} className="bg-danger hover:bg-danger/90" disabled={isSaving}>
              Eliminar
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default CategoriesPage;
