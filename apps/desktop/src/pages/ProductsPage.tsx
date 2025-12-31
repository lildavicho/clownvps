import { useState, useMemo } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Package,
  CheckCircle,
  XCircle,
  AlertCircle,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ProductForm, ProductFormData } from "@/components/ProductForm";
import { useToast } from "@/components/ui/toast";
import { formatCurrency } from "@/lib/export";

// Mapa de tipos de producto a etiquetas en español
const PRODUCT_TYPE_LABELS: Record<string, string> = {
  disposable: "Desechable",
  pod: "Pod",
  coil: "Resistencia",
  accessory: "Accesorio",
  eliquid: "E-Líquido",
};

type Product = {
  id: string;
  brand: string;
  model: string;
  flavor: string;
  nicotineStrength: string;
  puffs: number;
  sku: string;
  barcode: string;
  productType: string;
  price: number;
  purchasePrice: number;
  stock: number;
  minStock: number;
  status: "active" | "inactive";
  image?: string;
  categoryId?: string;
};

const MOCK_CATEGORIES = [
  { id: "c1", name: "Desechables" },
  { id: "c2", name: "Pods" },
  { id: "c3", name: "Accesorios" },
  { id: "c4", name: "Resistencias" },
  { id: "c5", name: "E-Líquidos" },
];

const MOCK_PRODUCTS: Product[] = [
  { id: "1", brand: "Spaceman", model: "18K", flavor: "Sandía Ice", nicotineStrength: "50mg", puffs: 18000, productType: "disposable", sku: "CV-100", barcode: "1234567890123", price: 28.00, purchasePrice: 18.00, stock: 45, minStock: 10, status: "active", categoryId: "c1" },
  { id: "2", brand: "Elf Bar", model: "BC5000", flavor: "Blue Razz", nicotineStrength: "50mg", puffs: 5000, productType: "disposable", sku: "CV-220", barcode: "1234567890124", price: 22.00, purchasePrice: 14.00, stock: 4, minStock: 10, status: "active", categoryId: "c1" },
  { id: "3", brand: "Lost Mary", model: "MO5000", flavor: "Mango Durazno", nicotineStrength: "50mg", puffs: 5000, productType: "disposable", sku: "CV-410", barcode: "1234567890125", price: 25.00, purchasePrice: 16.00, stock: 0, minStock: 5, status: "inactive", categoryId: "c1" },
  { id: "4", brand: "Fummo", model: "King 8000", flavor: "Uva Ice", nicotineStrength: "50mg", puffs: 8000, productType: "disposable", sku: "CV-310", barcode: "1234567890126", price: 30.00, purchasePrice: 20.00, stock: 28, minStock: 15, status: "active", categoryId: "c1" },
  { id: "5", brand: "RAZ", model: "TN9000", flavor: "Fresa Sandía", nicotineStrength: "50mg", puffs: 9000, productType: "disposable", sku: "CV-500", barcode: "1234567890127", price: 26.00, purchasePrice: 17.00, stock: 32, minStock: 10, status: "active", categoryId: "c1" },
  { id: "6", brand: "Geek Bar", model: "Pulse", flavor: "Menta", nicotineStrength: "20mg", puffs: 15000, productType: "disposable", sku: "CV-600", barcode: "1234567890128", price: 24.00, purchasePrice: 15.00, stock: 67, minStock: 20, status: "active", categoryId: "c1" },
  { id: "7", brand: "Genérico", model: "USB-C", flavor: "N/A", nicotineStrength: "0mg", puffs: 0, productType: "accessory", sku: "CV-700", barcode: "1234567890129", price: 8.00, purchasePrice: 3.00, stock: 15, minStock: 5, status: "active", categoryId: "c3" },
  { id: "8", brand: "SMOK", model: "RPM Coil 0.4Ω", flavor: "N/A", nicotineStrength: "0mg", puffs: 0, productType: "coil", sku: "CV-800", barcode: "1234567890130", price: 12.00, purchasePrice: 5.00, stock: 8, minStock: 5, status: "active", categoryId: "c4" },
];

const ITEMS_PER_PAGE = 6;

export const ProductsPage = () => {
  const [products, setProducts] = useState<Product[]>(MOCK_PRODUCTS);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [stockFilter, setStockFilter] = useState<"all" | "ok" | "low" | "out">("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const { toast } = useToast();

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesSearch =
        p.brand.toLowerCase().includes(search.toLowerCase()) ||
        p.flavor.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "all" || p.status === statusFilter;
      const stockStatus = p.stock === 0 ? "out" : p.stock <= p.minStock ? "low" : "ok";
      const matchesStock = stockFilter === "all" || stockStatus === stockFilter;
      const matchesType = typeFilter === "all" || p.productType === typeFilter;
      return matchesSearch && matchesStatus && matchesStock && matchesType;
    });
  }, [products, search, statusFilter, stockFilter, typeFilter]);

  const totalPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE);
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProducts, currentPage]);

  const stats = useMemo(() => ({
    total: products.length,
    active: products.filter((p) => p.status === "active").length,
    lowStock: products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length,
    outOfStock: products.filter((p) => p.stock === 0).length,
  }), [products]);

  const handleCreate = (data: ProductFormData) => {
    const newProduct: Product = {
      id: crypto.randomUUID(),
      brand: data.brand,
      model: data.model,
      flavor: data.flavor,
      nicotineStrength: data.nicotineStrength,
      puffs: data.puffs,
      productType: data.productType,
      sku: data.internalCode,
      barcode: data.barcode,
      price: data.salePrice,
      purchasePrice: data.purchasePrice,
      stock: data.stock,
      minStock: data.minStock,
      status: data.status,
      image: data.image,
      categoryId: data.categoryId,
    };
    setProducts((prev) => [newProduct, ...prev]);
    setIsCreateOpen(false);
    toast({ title: "Producto creado", description: `${data.brand} ${data.flavor}` });
  };

  const handleUpdate = (data: ProductFormData) => {
    if (!editProduct) return;
    setProducts((prev) =>
      prev.map((p) =>
        p.id === editProduct.id
          ? {
            ...p,
            brand: data.brand,
            model: data.model,
            flavor: data.flavor,
            nicotineStrength: data.nicotineStrength,
            puffs: data.puffs,
            productType: data.productType,
            sku: data.internalCode,
            barcode: data.barcode,
            price: data.salePrice,
            purchasePrice: data.purchasePrice,
            stock: data.stock,
            minStock: data.minStock,
            status: data.status,
            image: data.image,
            categoryId: data.categoryId,
          }
          : p
      )
    );
    setEditProduct(null);
    toast({ title: "Producto actualizado" });
  };

  const handleToggle = (id: string) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, status: p.status === "active" ? "inactive" : "active" } : p
      )
    );
  };

  const handleDelete = () => {
    if (!deleteId) return;
    setProducts((prev) => prev.filter((p) => p.id !== deleteId));
    setDeleteId(null);
    toast({ title: "Producto eliminado" });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted">Productos</p>
          <h1 className="text-2xl font-semibold text-text">Catálogo de Vapes</h1>
        </div>
        <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Agregar Producto
        </Button>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="cursor-pointer hover:border-accent/50" onClick={() => { setStatusFilter("all"); setStockFilter("all"); }}>
          <CardHeader>
            <CardDescription>Total Productos</CardDescription>
            <CardTitle>{stats.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="cursor-pointer hover:border-accent/50" onClick={() => setStatusFilter("active")}>
          <CardHeader>
            <CardDescription>Activos</CardDescription>
            <CardTitle className="text-success">{stats.active}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="cursor-pointer hover:border-warning/50" onClick={() => setStockFilter("low")}>
          <CardHeader>
            <CardDescription>Stock Bajo</CardDescription>
            <CardTitle className="text-warning">{stats.lowStock}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="cursor-pointer hover:border-danger/50" onClick={() => setStockFilter("out")}>
          <CardHeader>
            <CardDescription>Agotado</CardDescription>
            <CardTitle className="text-danger">{stats.outOfStock}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>Todos los Productos</CardTitle>
              <CardDescription>Administra tu inventario de vapes</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input
                  placeholder="Buscar marca, sabor, SKU..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                  className="pl-9"
                  aria-label="Buscar productos"
                />
              </div>
              <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setCurrentPage(1); }}>
                <SelectTrigger className="w-32" aria-label="Filtrar por tipo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="disposable">Desechable</SelectItem>
                  <SelectItem value="pod">Pod</SelectItem>
                  <SelectItem value="coil">Resistencia</SelectItem>
                  <SelectItem value="accessory">Accesorio</SelectItem>
                  <SelectItem value="eliquid">E-Líquido</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v as typeof statusFilter); setCurrentPage(1); }}>
                <SelectTrigger className="w-28" aria-label="Filtrar por estado">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Estado</SelectItem>
                  <SelectItem value="active">Activo</SelectItem>
                  <SelectItem value="inactive">Inactivo</SelectItem>
                </SelectContent>
              </Select>
              <Select value={stockFilter} onValueChange={(v) => { setStockFilter(v as typeof stockFilter); setCurrentPage(1); }}>
                <SelectTrigger className="w-28" aria-label="Filtrar por stock">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Stock</SelectItem>
                  <SelectItem value="ok">OK</SelectItem>
                  <SelectItem value="low">Bajo</SelectItem>
                  <SelectItem value="out">Agotado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {paginatedProducts.length === 0 ? (
            <EmptyState
              title="Sin productos"
              description="Ajusta tu búsqueda o filtros"
              icon={<Package className="h-6 w-6" />}
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead className="text-center">Tipo</TableHead>
                      <TableHead className="text-right">Precio</TableHead>
                      <TableHead className="text-center">Stock</TableHead>
                      <TableHead className="text-center">Estado</TableHead>
                      <TableHead className="text-center">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedProducts.map((product) => {
                      const stockStatus = product.stock === 0 ? "out" : product.stock <= product.minStock ? "low" : "ok";
                      return (
                        <TableRow key={product.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              {product.image ? (
                                <img src={product.image} alt={product.brand} className="h-10 w-10 rounded-lg object-cover" />
                              ) : (
                                <div className="grid h-10 w-10 place-items-center rounded-lg bg-panel-2">
                                  <Package className="h-5 w-5 text-muted" />
                                </div>
                              )}
                              <div>
                                <p className="font-medium text-text">{product.brand} {product.model}</p>
                                <p className="text-xs text-muted">{product.flavor} • {product.nicotineStrength}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-sm">{product.sku}</TableCell>
                          <TableCell className="text-center">
                            <Badge variant="outline" className="text-[10px]">
                              {PRODUCT_TYPE_LABELS[product.productType] || product.productType}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-semibold text-accent">
                            {formatCurrency(product.price)}
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-2">
                              {stockStatus === "out" && <AlertCircle className="h-4 w-4 text-danger" />}
                              {stockStatus === "low" && <AlertCircle className="h-4 w-4 text-warning" />}
                              {stockStatus === "ok" && <CheckCircle className="h-4 w-4 text-success" />}
                              <span className={stockStatus === "out" ? "text-danger font-semibold" : stockStatus === "low" ? "text-warning" : ""}>
                                {product.stock}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant={product.status === "active" ? "success" : "outline"}>
                              {product.status === "active" ? "Activo" : "Inactivo"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-center gap-1">
                              <Button variant="ghost" size="sm" onClick={() => setEditProduct(product)} className="h-8 w-8 p-0" aria-label={`Editar ${product.brand}`}>
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => handleToggle(product.id)} className="h-8 w-8 p-0" aria-label={`Cambiar estado de ${product.brand}`}>
                                {product.status === "active" ? <XCircle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => setDeleteId(product.id)} className="h-8 w-8 p-0 text-danger hover:bg-danger-light" aria-label={`Eliminar ${product.brand}`}>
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
              <div className="mt-4 flex justify-center">
                <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Create Modal */}
      <Modal open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <ModalContent className="w-full max-w-2xl mx-auto max-h-[90vh] overflow-y-auto">
          <ModalHeader>
            <ModalTitle>Crear Producto</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <ProductForm
              categories={MOCK_CATEGORIES}
              onSubmit={handleCreate}
              onCancel={() => setIsCreateOpen(false)}
            />
          </ModalBody>
        </ModalContent>
      </Modal>

      {/* Edit Modal */}
      <Modal open={!!editProduct} onOpenChange={(open) => !open && setEditProduct(null)}>
        <ModalContent className="w-full max-w-2xl mx-auto max-h-[90vh] overflow-y-auto">
          <ModalHeader>
            <ModalTitle>Editar Producto</ModalTitle>
          </ModalHeader>
          <ModalBody>
            {editProduct && (
              <ProductForm
                initialData={{
                  id: editProduct.id,
                  brand: editProduct.brand,
                  model: editProduct.model,
                  flavor: editProduct.flavor,
                  nicotineStrength: editProduct.nicotineStrength,
                  puffs: editProduct.puffs,
                  productType: editProduct.productType as ProductFormData["productType"],
                  internalCode: editProduct.sku,
                  barcode: editProduct.barcode,
                  purchasePrice: editProduct.purchasePrice,
                  salePrice: editProduct.price,
                  stock: editProduct.stock,
                  minStock: editProduct.minStock,
                  status: editProduct.status,
                  image: editProduct.image,
                  categoryId: editProduct.categoryId,
                }}
                categories={MOCK_CATEGORIES}
                onSubmit={handleUpdate}
                onCancel={() => setEditProduct(null)}
              />
            )}
          </ModalBody>
        </ModalContent>
      </Modal>

      {/* Delete Confirmation */}
      <Modal open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <ModalContent className="w-full max-w-sm mx-auto">
          <ModalHeader>
            <ModalTitle>¿Eliminar Producto?</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">
              Esta acción no se puede deshacer. El producto será eliminado permanentemente del catálogo.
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
