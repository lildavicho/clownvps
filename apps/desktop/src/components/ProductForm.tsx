import { useMemo, useState } from 'react';
import { z } from 'zod';
import { Package, Image as ImageIcon, Tag, Droplets, Zap, DollarSign, Layers } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import { uploadProductImage } from '@/lib/imagekit';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export interface ProductFormData {
  name: string;
  brand: string;
  model: string;
  flavor: string;
  nicotine: string;
  puffs: number;
  price: number;
  cost: number;
  stock: number;
  image: File | null;
}

const BRANDS = ['Geek Bar', 'Elf Bar', 'Lost Mary', 'Spaceman', 'Vaporesso', 'Otro'] as const;
const NICOTINE = ['0mg', '20mg', '35mg', '50mg'] as const;

const productSchema = z.object({
  name: z.string().min(1),
  brand: z.string().min(1),
  model: z.string().optional(),
  flavor: z.string().min(1),
  nicotine: z.enum(NICOTINE),
  puffs: z.number().int().min(0),
  price: z.number().min(0.01),
  cost: z.number().min(0.01),
  stock: z.number().int().min(0),
  image: z.instanceof(File),
});

const initialState: ProductFormData = {
  name: '',
  brand: '',
  model: '',
  flavor: '',
  nicotine: '50mg',
  puffs: 0,
  price: 0,
  cost: 0,
  stock: 0,
  image: null,
};

export function ProductForm(props: { className?: string; onCreated?: () => void }) {
  const { toast } = useToast();
  const [data, setData] = useState<ProductFormData>(initialState);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const previewUrl = useMemo(() => {
    if (!data.image) return null;
    return URL.createObjectURL(data.image);
  }, [data.image]);

  const setField = <K extends keyof ProductFormData>(key: K, value: ProductFormData[K]) => {
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const reset = () => {
    setData(initialState);
    setUploadProgress(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const parsed = productSchema.safeParse(data);
    if (!parsed.success) {
      toast({
        title: 'Error',
        description: 'Revisa los campos del producto.',
      });
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);

    try {
      const imageUrl = await uploadProductImage(parsed.data.image, {
        onProgress: (percent: number) => setUploadProgress(percent),
      });

      await api.products.create({
        name: parsed.data.name,
        brand: parsed.data.brand,
        model: parsed.data.model || undefined,
        flavor: parsed.data.flavor,
        nicotine: parsed.data.nicotine,
        puffs: parsed.data.puffs,
        price: parsed.data.price,
        cost: parsed.data.cost,
        stock: parsed.data.stock,
        image_url: imageUrl,
      });

      toast({
        title: 'Producto creado',
        description: 'Se guardó el producto y su imagen.',
      });

      reset();
      props.onCreated?.();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error desconocido';
      toast({
        title: 'No se pudo crear el producto',
        description: message,
        variant: 'warning',
      });
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={cn('space-y-6', props.className)}>
      {/* Header with gradient accent */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-transparent p-6 ring-1 ring-emerald-500/20">
        <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-emerald-500/10 blur-2xl" />
        <div className="relative flex items-start gap-5">
          {/* Image Preview */}
          <div className="group relative">
            <div className="relative h-28 w-28 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 ring-2 ring-white/50 transition-all duration-300 group-hover:ring-emerald-400/50 dark:from-slate-800 dark:to-slate-900 dark:ring-slate-700">
              {previewUrl ? (
                <img src={previewUrl} alt="Preview" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <ImageIcon className="h-10 w-10 text-slate-400" />
                </div>
              )}
            </div>
            {uploadProgress !== null && (
              <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/60">
                <div className="text-center">
                  <div className="text-2xl font-bold text-white">{uploadProgress}%</div>
                  <div className="text-xs text-white/70">Subiendo...</div>
                </div>
              </div>
            )}
          </div>
          {/* Upload Area */}
          <div className="flex-1 space-y-3">
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-emerald-600" />
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Imagen del producto</span>
            </div>
            <label className="group flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-white/50 px-4 py-3 transition-all hover:border-emerald-400 hover:bg-emerald-50/50 dark:border-slate-600 dark:bg-slate-800/50 dark:hover:border-emerald-500 dark:hover:bg-emerald-900/20">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setField('image', e.target.files?.[0] ?? null)}
                disabled={isSubmitting}
                className="hidden"
              />
              <div className="rounded-lg bg-emerald-100 p-2 transition-colors group-hover:bg-emerald-200 dark:bg-emerald-900/50 dark:group-hover:bg-emerald-800">
                <ImageIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {data.image ? data.image.name : 'Seleccionar imagen'}
                </p>
                <p className="text-xs text-slate-500">PNG, JPG hasta 5MB</p>
              </div>
            </label>
          </div>
        </div>
      </div>

      {/* Basic Info Section */}
      <div className="space-y-4 rounded-xl bg-white/60 p-5 ring-1 ring-slate-200/80 backdrop-blur dark:bg-slate-800/60 dark:ring-slate-700/80">
        <div className="flex items-center gap-2 pb-2">
          <Tag className="h-4 w-4 text-emerald-600" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Información básica</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Nombre del producto *</label>
            <Input
              value={data.name}
              onChange={(e) => setField('name', e.target.value)}
              disabled={isSubmitting}
              placeholder="Ej: Geek Bar Strawberry Ice"
              className="border-slate-200 bg-white focus:border-emerald-400 focus:ring-emerald-400/20 dark:border-slate-600 dark:bg-slate-900"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Marca *</label>
            <Select value={data.brand} onValueChange={(v) => setField('brand', v)} disabled={isSubmitting}>
              <SelectTrigger className="border-slate-200 bg-white focus:border-emerald-400 focus:ring-emerald-400/20 dark:border-slate-600 dark:bg-slate-900">
                <SelectValue placeholder="Seleccionar marca" />
              </SelectTrigger>
              <SelectContent>
                {BRANDS.map((brand) => (
                  <SelectItem key={brand} value={brand}>
                    {brand}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Modelo</label>
            <Input
              value={data.model}
              onChange={(e) => setField('model', e.target.value)}
              disabled={isSubmitting}
              placeholder="Ej: Pulse 15000"
              className="border-slate-200 bg-white focus:border-emerald-400 focus:ring-emerald-400/20 dark:border-slate-600 dark:bg-slate-900"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Sabor *</label>
            <Input
              value={data.flavor}
              onChange={(e) => setField('flavor', e.target.value)}
              disabled={isSubmitting}
              placeholder="Ej: Strawberry Ice"
              className="border-slate-200 bg-white focus:border-emerald-400 focus:ring-emerald-400/20 dark:border-slate-600 dark:bg-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Specs Section */}
      <div className="space-y-4 rounded-xl bg-white/60 p-5 ring-1 ring-slate-200/80 backdrop-blur dark:bg-slate-800/60 dark:ring-slate-700/80">
        <div className="flex items-center gap-2 pb-2">
          <Droplets className="h-4 w-4 text-blue-600" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Especificaciones</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Nicotina *</label>
            <Select value={data.nicotine} onValueChange={(v) => setField('nicotine', v as ProductFormData['nicotine'])} disabled={isSubmitting}>
              <SelectTrigger className="border-slate-200 bg-white focus:border-blue-400 focus:ring-blue-400/20 dark:border-slate-600 dark:bg-slate-900">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NICOTINE.map((n) => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Puffs *</label>
            <div className="relative">
              <Zap className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-500" />
              <Input
                type="number"
                min={0}
                value={Number.isFinite(data.puffs) ? data.puffs : 0}
                onChange={(e) => setField('puffs', Number(e.target.value))}
                disabled={isSubmitting}
                className="border-slate-200 bg-white pl-10 focus:border-blue-400 focus:ring-blue-400/20 dark:border-slate-600 dark:bg-slate-900"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Pricing Section */}
      <div className="space-y-4 rounded-xl bg-gradient-to-br from-amber-50/80 to-orange-50/50 p-5 ring-1 ring-amber-200/80 backdrop-blur dark:from-amber-900/20 dark:to-orange-900/10 dark:ring-amber-700/50">
        <div className="flex items-center gap-2 pb-2">
          <DollarSign className="h-4 w-4 text-amber-600" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Precios e inventario</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Precio venta *</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-emerald-600">$</span>
              <Input
                type="number"
                min={0.01}
                step={0.01}
                value={Number.isFinite(data.price) ? data.price : 0}
                onChange={(e) => setField('price', Number(e.target.value))}
                disabled={isSubmitting}
                className="border-amber-200 bg-white pl-8 focus:border-emerald-400 focus:ring-emerald-400/20 dark:border-amber-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Precio compra *</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">$</span>
              <Input
                type="number"
                min={0.01}
                step={0.01}
                value={Number.isFinite(data.cost) ? data.cost : 0}
                onChange={(e) => setField('cost', Number(e.target.value))}
                disabled={isSubmitting}
                className="border-amber-200 bg-white pl-8 focus:border-amber-400 focus:ring-amber-400/20 dark:border-amber-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Stock inicial *</label>
            <div className="relative">
              <Layers className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-500" />
              <Input
                type="number"
                min={0}
                step={1}
                value={Number.isFinite(data.stock) ? data.stock : 0}
                onChange={(e) => setField('stock', Number(e.target.value))}
                disabled={isSubmitting}
                className="border-amber-200 bg-white pl-10 focus:border-blue-400 focus:ring-blue-400/20 dark:border-amber-700 dark:bg-slate-900"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" onClick={reset} disabled={isSubmitting} className="text-slate-500 hover:text-slate-700">
          Limpiar
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="bg-gradient-to-r from-emerald-600 to-teal-600 px-6 font-semibold text-white shadow-lg shadow-emerald-500/25 transition-all hover:from-emerald-500 hover:to-teal-500 hover:shadow-emerald-500/40"
        >
          {isSubmitting ? (
            <span className="flex items-center gap-2">
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Guardando...
            </span>
          ) : (
            'Crear Producto'
          )}
        </Button>
      </div>
    </form>
  );
}

export default ProductForm;

