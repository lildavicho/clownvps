import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal, ModalBody, ModalContent, ModalHeader, ModalTitle } from '@/components/ui/modal';
import { ProductForm } from '@/components/ProductForm';
import { api, type Product } from '@/lib/api';
import { getCloudinaryThumbnail } from '@/lib/cloudinary';

export function ProductsPage() {
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: async (): Promise<Product[]> => {
      const response = await api.products.getAll();
      return response.data ?? [];
    },
    refetchOnWindowFocus: false,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text">Productos</h1>
          <p className="text-sm text-muted">Catálogo con imágenes (Cloudinary) y precios.</p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Crear producto
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Listado</CardTitle>
          <CardDescription>Se actualiza desde el backend.</CardDescription>
        </CardHeader>
        <CardContent>
          {productsQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando…</div>
          ) : productsQuery.isError ? (
            <EmptyState
              title="No se pudieron cargar productos"
              description={productsQuery.error instanceof Error ? productsQuery.error.message : 'Error desconocido'}
              action={
                <Button variant="outline" onClick={() => void productsQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : (productsQuery.data?.length ?? 0) === 0 ? (
            <EmptyState title="Sin productos" description="Crea tu primer producto para empezar." />
          ) : (
            <div className="rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Imagen</TableHead>
                    <TableHead>Nombre</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Precio</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productsQuery.data?.map((product) => {
                    const firstVariant = product.variants?.[0];
                    const img = firstVariant?.image_url ? getCloudinaryThumbnail(firstVariant.image_url, 64) : null;
                    return (
                      <TableRow key={product.id}>
                        <TableCell>
                          <div className="h-10 w-10 overflow-hidden rounded-lg border border-border bg-panel-2">
                            {img ? <img src={img} alt={product.name} className="h-full w-full object-cover" /> : null}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">{product.name}</TableCell>
                        <TableCell className="text-xs text-muted">{firstVariant?.sku ?? '—'}</TableCell>
                        <TableCell className="text-right font-semibold">
                          {firstVariant?.price !== undefined ? `$${Number(firstVariant.price).toFixed(2)}` : '—'}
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
        <ModalContent className="w-full max-w-3xl mx-auto max-h-[90vh] overflow-y-auto">
          <ModalHeader>
            <ModalTitle>Crear producto</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <ProductForm
              onCreated={() => {
                setIsCreateOpen(false);
                void queryClient.invalidateQueries({ queryKey: ['products'] });
              }}
            />
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}

export default ProductsPage;

