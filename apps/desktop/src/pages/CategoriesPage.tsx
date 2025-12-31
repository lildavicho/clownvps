import { useState, useMemo } from "react";
import {
    Plus,
    Pencil,
    Trash2,
    FolderTree,
    Package,
    Search,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import {
    Modal,
    ModalContent,
    ModalHeader,
    ModalTitle,
    ModalBody,
    ModalFooter,
    ModalClose,
} from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

type Category = {
    id: string;
    name: string;
    description: string;
    productCount: number;
    colorIndex: number;
};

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

const MOCK_CATEGORIES: Category[] = [
    { id: "c1", name: "Desechables", description: "Vapes de un solo uso", productCount: 45, colorIndex: 0 },
    { id: "c2", name: "Pods", description: "Sistemas de pod recargables", productCount: 23, colorIndex: 1 },
    { id: "c3", name: "Accesorios", description: "Cargadores, fundas, etc.", productCount: 12, colorIndex: 2 },
    { id: "c4", name: "Resistencias", description: "Coils de repuesto", productCount: 18, colorIndex: 3 },
    { id: "c5", name: "E-Líquidos", description: "Jugos embotellados", productCount: 8, colorIndex: 4 },
];

export const CategoriesPage = () => {
    const [categories, setCategories] = useState<Category[]>(MOCK_CATEGORIES);
    const [search, setSearch] = useState("");
    const [editCategory, setEditCategory] = useState<Category | null>(null);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [formName, setFormName] = useState("");
    const [formDesc, setFormDesc] = useState("");
    const [formColorIndex, setFormColorIndex] = useState(0);
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const { toast } = useToast();

    const filteredCategories = useMemo(() => {
        if (!search.trim()) return categories;
        const q = search.toLowerCase();
        return categories.filter(
            (c) => c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
        );
    }, [categories, search]);

    const openCreate = () => {
        setFormName("");
        setFormDesc("");
        setFormColorIndex(Math.floor(Math.random() * CATEGORY_COLORS.length));
        setIsCreateOpen(true);
    };

    const openEdit = (category: Category) => {
        setFormName(category.name);
        setFormDesc(category.description);
        setFormColorIndex(category.colorIndex);
        setEditCategory(category);
    };

    const handleCreate = () => {
        if (!formName.trim()) return;
        const newCat: Category = {
            id: crypto.randomUUID(),
            name: formName,
            description: formDesc,
            productCount: 0,
            colorIndex: formColorIndex,
        };
        setCategories((prev) => [...prev, newCat]);
        setIsCreateOpen(false);
        toast({ title: "Categoría creada", description: formName });
    };

    const handleUpdate = () => {
        if (!editCategory || !formName.trim()) return;
        setCategories((prev) =>
            prev.map((c) =>
                c.id === editCategory.id
                    ? { ...c, name: formName, description: formDesc, colorIndex: formColorIndex }
                    : c
            )
        );
        setEditCategory(null);
        toast({ title: "Categoría actualizada", description: formName });
    };

    const handleDelete = () => {
        if (!deleteId) return;
        setCategories((prev) => prev.filter((c) => c.id !== deleteId));
        setDeleteId(null);
        toast({ title: "Categoría eliminada" });
    };

    const totalProducts = useMemo(
        () => categories.reduce((sum, c) => sum + c.productCount, 0),
        [categories]
    );

    const ColorPicker = ({ selected, onSelect }: { selected: number; onSelect: (i: number) => void }) => (
        <div className="flex flex-wrap gap-2">
            {CATEGORY_COLORS.map((color, index) => (
                <button
                    key={index}
                    type="button"
                    onClick={() => onSelect(index)}
                    aria-label={`Seleccionar color ${index + 1}${selected === index ? ' (seleccionado)' : ''}`}
                    data-selected={selected === index || undefined}
                    className={`h-8 w-8 rounded-lg ${color.bg} transition-transform ${selected === index ? `scale-110 ring-2 ${color.ring} ring-offset-2` : ""
                        }`}
                />
            ))}
        </div>
    );

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <p className="text-sm uppercase tracking-widest text-muted">Categorías</p>
                    <h1 className="text-2xl font-semibold text-text">Grupos de Productos</h1>
                </div>
                <Button onClick={openCreate} className="gap-2">
                    <Plus className="h-4 w-4" />
                    Agregar Categoría
                </Button>
            </div>

            {/* Stats */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader>
                        <CardDescription>Total Categorías</CardDescription>
                        <CardTitle className="flex items-center gap-2">
                            <FolderTree className="h-5 w-5 text-accent" />
                            {categories.length}
                        </CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader>
                        <CardDescription>Total Productos</CardDescription>
                        <CardTitle className="flex items-center gap-2">
                            <Package className="h-5 w-5 text-accent-2" />
                            {totalProducts}
                        </CardTitle>
                    </CardHeader>
                </Card>
            </div>

            {/* Table */}
            <Card>
                <CardHeader>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
                    {filteredCategories.length === 0 ? (
                        <EmptyState
                            title="Sin categorías"
                            description="Crea tu primera categoría para organizar productos"
                            icon={<FolderTree className="h-6 w-6" />}
                            action={
                                <Button onClick={openCreate} variant="outline" size="sm">
                                    <Plus className="mr-2 h-4 w-4" />
                                    Agregar Categoría
                                </Button>
                            }
                        />
                    ) : (
                        <div className="overflow-x-auto">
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
                                        const colorClass =
                                            CATEGORY_COLORS[cat.colorIndex] ??
                                            CATEGORY_COLORS[0] ?? {
                                                bg: "bg-panel-2",
                                                ring: "ring-border",
                                            };
                                        return (
                                            <TableRow key={cat.id}>
                                                <TableCell>
                                                    <div className="flex items-center gap-3">
                                                        <div className={`h-8 w-8 rounded-lg ${colorClass.bg}`} />
                                                        <span className="font-medium text-text">{cat.name}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-muted">{cat.description}</TableCell>
                                                <TableCell className="text-center">
                                                    <Badge variant="outline">{cat.productCount}</Badge>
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

            {/* Create Modal */}
            <Modal open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <ModalContent className="w-full max-w-md mx-auto">
                    <ModalHeader>
                        <ModalTitle>Crear Categoría</ModalTitle>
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
                            />
                        </div>
                        <div className="space-y-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                                Color
                            </span>
                            <ColorPicker selected={formColorIndex} onSelect={setFormColorIndex} />
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <ModalClose asChild>
                            <Button variant="ghost">Cancelar</Button>
                        </ModalClose>
                        <Button onClick={handleCreate}>Crear</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Edit Modal */}
            <Modal open={!!editCategory} onOpenChange={(open) => !open && setEditCategory(null)}>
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
                            />
                        </div>
                        <div className="space-y-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                                Color
                            </span>
                            <ColorPicker selected={formColorIndex} onSelect={setFormColorIndex} />
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <ModalClose asChild>
                            <Button variant="ghost">Cancelar</Button>
                        </ModalClose>
                        <Button onClick={handleUpdate}>Guardar Cambios</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Delete Confirmation */}
            <Modal open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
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
                            <Button variant="ghost">Cancelar</Button>
                        </ModalClose>
                        <Button onClick={handleDelete} className="bg-danger hover:bg-danger/90">
                            Eliminar
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
};
