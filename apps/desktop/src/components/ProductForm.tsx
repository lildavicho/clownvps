import { useMemo, useState } from 'react';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import { uploadToCloudinary } from '@/lib/cloudinary';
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
      const imageUrl = await uploadToCloudinary(parsed.data.image, {
        onProgress: (percent) => setUploadProgress(percent),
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
    <form onSubmit={handleSubmit} className={cn('space-y-5', props.className)}>
      <div className="space-y-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-muted">Imagen *</label>
        <div className="flex items-center gap-4">
          <div className="h-24 w-24 overflow-hidden rounded-xl border border-border bg-panel-2">
            {previewUrl ? <img src={previewUrl} alt="Preview" className="h-full w-full object-cover" /> : null}
          </div>
          <div className="flex flex-col gap-2">
            <Input
              type="file"
              accept="image/*"
              onChange={(e) => setField('image', e.target.files?.[0] ?? null)}
              disabled={isSubmitting}
            />
            {uploadProgress !== null ? (
              <div className="w-64">
                <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                  <div className="h-2 bg-accent" style={{ width: `${uploadProgress}%` }} />
                </div>
                <div className="mt-1 text-xs text-muted">{uploadProgress}%</div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">Nombre *</label>
          <Input value={data.name} onChange={(e) => setField('name', e.target.value)} disabled={isSubmitting} />
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">Marca *</label>
          <Select value={data.brand} onValueChange={(v) => setField('brand', v)} disabled={isSubmitting}>
            <SelectTrigger>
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
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">Modelo</label>
          <Input value={data.model} onChange={(e) => setField('model', e.target.value)} disabled={isSubmitting} />
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">Sabor *</label>
          <Input value={data.flavor} onChange={(e) => setField('flavor', e.target.value)} disabled={isSubmitting} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">Nicotina *</label>
          <Select value={data.nicotine} onValueChange={(v) => setField('nicotine', v as ProductFormData['nicotine'])} disabled={isSubmitting}>
            <SelectTrigger>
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
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">Puffs *</label>
          <Input
            type="number"
            min={0}
            value={Number.isFinite(data.puffs) ? data.puffs : 0}
            onChange={(e) => setField('puffs', Number(e.target.value))}
            disabled={isSubmitting}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">Precio venta *</label>
          <Input
            type="number"
            min={0.01}
            step={0.01}
            value={Number.isFinite(data.price) ? data.price : 0}
            onChange={(e) => setField('price', Number(e.target.value))}
            disabled={isSubmitting}
          />
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">Precio compra *</label>
          <Input
            type="number"
            min={0.01}
            step={0.01}
            value={Number.isFinite(data.cost) ? data.cost : 0}
            onChange={(e) => setField('cost', Number(e.target.value))}
            disabled={isSubmitting}
          />
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">Stock inicial *</label>
          <Input
            type="number"
            min={0}
            step={1}
            value={Number.isFinite(data.stock) ? data.stock : 0}
            onChange={(e) => setField('stock', Number(e.target.value))}
            disabled={isSubmitting}
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" onClick={reset} disabled={isSubmitting}>
          Reset
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Guardando…' : 'Crear Producto'}
        </Button>
      </div>
    </form>
  );
}

export default ProductForm;
