import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ImageUpload } from "@/components/ImageUpload";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

export type ProductFormData = {
    id?: string;
    brand: string;
    model: string;
    flavor: string;
    nicotineStrength: string;
    puffs: number;
    internalCode: string;
    barcode: string;
    purchasePrice: number;
    salePrice: number;
    stock: number;
    minStock: number;
    categoryId: string;
    productType: "disposable" | "pod" | "coil" | "accessory" | "eliquid";
    image?: string;
    status: "active" | "inactive";
};

type ProductFormProps = {
    initialData?: Partial<ProductFormData>;
    categories: { id: string; name: string }[];
    onSubmit: (data: ProductFormData) => void;
    onCancel: () => void;
    isLoading?: boolean;
};

const defaultData: ProductFormData = {
    brand: "",
    model: "",
    flavor: "",
    nicotineStrength: "50mg",
    puffs: 0,
    internalCode: "",
    barcode: "",
    purchasePrice: 0,
    salePrice: 0,
    stock: 0,
    minStock: 5,
    categoryId: "",
    productType: "disposable",
    image: undefined,
    status: "active",
};

const NICOTINE_OPTIONS = ["0mg", "20mg", "35mg", "50mg", "Salt 20mg", "Salt 50mg"];
const PRODUCT_TYPE_OPTIONS = [
    { value: "disposable", label: "Vape Desechable" },
    { value: "pod", label: "Sistema Pod" },
    { value: "coil", label: "Resistencia / Coil" },
    { value: "accessory", label: "Accesorio" },
    { value: "eliquid", label: "E-Líquido" },
];

export const ProductForm = ({
    initialData,
    categories,
    onSubmit,
    onCancel,
    isLoading,
}: ProductFormProps) => {
    const [data, setData] = useState<ProductFormData>({
        ...defaultData,
        ...initialData,
    });

    const handleChange = (field: keyof ProductFormData, value: unknown) => {
        setData((prev) => ({ ...prev, [field]: value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(data);
    };

    const margin = data.salePrice - data.purchasePrice;
    const marginPercent = data.purchasePrice > 0 ? (margin / data.purchasePrice) * 100 : 0;

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {/* Imagen */}
            <div className="flex justify-center">
                <ImageUpload
                    value={data.image}
                    onChange={(value) => handleChange("image", value)}
                />
            </div>

            {/* Tipo de Producto */}
            <div className="space-y-2">
                <label htmlFor="product-type" className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Tipo de Producto *
                </label>
                <Select
                    value={data.productType}
                    onValueChange={(value) => handleChange("productType", value)}
                >
                    <SelectTrigger id="product-type">
                        <SelectValue placeholder="Seleccionar tipo" />
                    </SelectTrigger>
                    <SelectContent>
                        {PRODUCT_TYPE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {/* Marca y Modelo */}
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                    <label htmlFor="brand" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Marca *
                    </label>
                    <Input
                        id="brand"
                        value={data.brand}
                        onChange={(e) => handleChange("brand", e.target.value)}
                        placeholder="Spaceman, Elf Bar, Lost Mary..."
                        required
                    />
                </div>
                <div className="space-y-2">
                    <label htmlFor="model" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Modelo / Versión
                    </label>
                    <Input
                        id="model"
                        value={data.model}
                        onChange={(e) => handleChange("model", e.target.value)}
                        placeholder="18K, BC5000, MO5000..."
                    />
                </div>
            </div>

            {/* Sabor y Nicotina */}
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                    <label htmlFor="flavor" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Sabor *
                    </label>
                    <Input
                        id="flavor"
                        value={data.flavor}
                        onChange={(e) => handleChange("flavor", e.target.value)}
                        placeholder="Sandía, Blue Razz, Menta..."
                        required
                    />
                </div>
                <div className="space-y-2">
                    <label htmlFor="nicotine" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Nivel de Nicotina
                    </label>
                    <Select
                        value={data.nicotineStrength}
                        onValueChange={(value) => handleChange("nicotineStrength", value)}
                    >
                        <SelectTrigger id="nicotine">
                            <SelectValue placeholder="Seleccionar nivel" />
                        </SelectTrigger>
                        <SelectContent>
                            {NICOTINE_OPTIONS.map((opt) => (
                                <SelectItem key={opt} value={opt}>
                                    {opt}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Puffs (solo para desechables) */}
            {(data.productType === "disposable" || data.productType === "pod") && (
                <div className="space-y-2">
                    <label htmlFor="puffs" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Cantidad de Puffs
                    </label>
                    <Input
                        id="puffs"
                        type="number"
                        value={data.puffs || ""}
                        onChange={(e) => handleChange("puffs", parseInt(e.target.value) || 0)}
                        placeholder="8000, 10000, 18000..."
                    />
                </div>
            )}

            {/* Códigos */}
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                    <label htmlFor="internal-code" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Código Interno (SKU) *
                    </label>
                    <Input
                        id="internal-code"
                        value={data.internalCode}
                        onChange={(e) => handleChange("internalCode", e.target.value)}
                        placeholder="CV-100"
                        required
                    />
                </div>
                <div className="space-y-2">
                    <label htmlFor="barcode" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Código de Barras (EAN/UPC)
                    </label>
                    <Input
                        id="barcode"
                        value={data.barcode}
                        onChange={(e) => handleChange("barcode", e.target.value)}
                        placeholder="1234567890123"
                    />
                </div>
            </div>

            {/* Categoría */}
            <div className="space-y-2">
                <label htmlFor="category" className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Categoría
                </label>
                <Select
                    value={data.categoryId}
                    onValueChange={(value) => handleChange("categoryId", value)}
                >
                    <SelectTrigger id="category">
                        <SelectValue placeholder="Seleccionar categoría" />
                    </SelectTrigger>
                    <SelectContent>
                        {categories.map((cat) => (
                            <SelectItem key={cat.id} value={cat.id}>
                                {cat.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {/* Precios */}
            <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                    <label htmlFor="purchase-price" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Precio de Compra ($) *
                    </label>
                    <Input
                        id="purchase-price"
                        type="number"
                        step="0.01"
                        value={data.purchasePrice || ""}
                        onChange={(e) => handleChange("purchasePrice", parseFloat(e.target.value) || 0)}
                        placeholder="0.00"
                        required
                    />
                </div>
                <div className="space-y-2">
                    <label htmlFor="sale-price" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Precio de Venta ($) *
                    </label>
                    <Input
                        id="sale-price"
                        type="number"
                        step="0.01"
                        value={data.salePrice || ""}
                        onChange={(e) => handleChange("salePrice", parseFloat(e.target.value) || 0)}
                        placeholder="0.00"
                        required
                    />
                </div>
                <div className="space-y-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Margen
                    </span>
                    <div className="flex h-10 items-center rounded-xl bg-panel-2 px-3 text-sm">
                        <span className={margin >= 0 ? "text-success" : "text-danger"}>
                            ${margin.toFixed(2)} ({marginPercent.toFixed(1)}%)
                        </span>
                    </div>
                </div>
            </div>

            {/* Stock */}
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                    <label htmlFor="stock" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Stock Actual
                    </label>
                    <Input
                        id="stock"
                        type="number"
                        value={data.stock || ""}
                        onChange={(e) => handleChange("stock", parseInt(e.target.value) || 0)}
                        placeholder="0"
                    />
                </div>
                <div className="space-y-2">
                    <label htmlFor="min-stock" className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Stock Mínimo (Alerta)
                    </label>
                    <Input
                        id="min-stock"
                        type="number"
                        value={data.minStock || ""}
                        onChange={(e) => handleChange("minStock", parseInt(e.target.value) || 0)}
                        placeholder="5"
                    />
                </div>
            </div>

            {/* Estado */}
            <div className="space-y-2">
                <label htmlFor="status" className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Estado
                </label>
                <Select
                    value={data.status}
                    onValueChange={(value) => handleChange("status", value)}
                >
                    <SelectTrigger id="status" className="w-40">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="active">Activo</SelectItem>
                        <SelectItem value="inactive">Inactivo</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {/* Acciones */}
            <div className="flex flex-col gap-3 pt-4 border-t border-border sm:flex-row sm:items-center sm:justify-end">
                <Button type="button" variant="ghost" onClick={onCancel}>
                    Cancelar
                </Button>
                <Button type="submit" disabled={isLoading}>
                    {isLoading ? "Guardando..." : initialData?.id ? "Actualizar Producto" : "Crear Producto"}
                </Button>
            </div>
        </form>
    );
};
