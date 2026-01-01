import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle, Clock, CreditCard, MapPin, RefreshCw, XCircle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { api, type PendingSale } from '@/lib/api';
import { useWebSocket } from '@/lib/websocket/client';

type TimeFilter = 'all' | '24h' | '48h';

const playNotificationSound = () => {
  try {
    const audio = new Audio('/notification.mp3');
    audio.volume = 0.5;
    void audio.play();
  } catch {
    // ignore
  }
};

const showDesktopNotification = (sale: PendingSale) => {
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const title = 'Nueva venta pendiente';
  const body = `${sale.customer_phone} - $${sale.total.toFixed(2)}`;

  const notif = new Notification(title, {
    body,
    icon: '/logo.png',
    tag: sale.id,
  });

  notif.onclick = () => {
    window.focus();
    window.location.hash = '#/pending-sales';
  };
};

function formatTimeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  const now = Date.now();
  const diff = Math.max(0, now - then);
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);

  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Hace ${days} d`;
}

export const PendingSalesPage = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { onNewPendingSale, onSaleConfirmed, isConnected } = useWebSocket();

  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [action, setAction] = useState<null | { type: 'confirm' | 'cancel'; sale: PendingSale }>(null);

  const knownIdsRef = useRef<Set<string>>(new Set());

  const pendingSalesQuery = useQuery({
    queryKey: ['pending-sales'],
    queryFn: async (): Promise<PendingSale[]> => {
      const response = await api.pendingSales.getAll({ status: 'pending', limit: 50 });
      return response.data ?? [];
    },
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
  });

  const filteredSales = useMemo(() => {
    const sales = pendingSalesQuery.data ?? [];
    if (timeFilter === 'all') return sales;
    const windowMs = timeFilter === '24h' ? 24 * 60 * 60 * 1000 : 48 * 60 * 60 * 1000;
    const cutoff = Date.now() - windowMs;
    return sales.filter((sale) => new Date(sale.created_at).getTime() >= cutoff);
  }, [pendingSalesQuery.data, timeFilter]);

  // Ask permission once
  useEffect(() => {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      void Notification.requestPermission();
    }
  }, []);

  // Detect new sales on polling updates
  useEffect(() => {
    const sales = pendingSalesQuery.data ?? [];
    const known = knownIdsRef.current;

    const newlySeen: PendingSale[] = [];
    for (const sale of sales) {
      if (!known.has(sale.id)) {
        newlySeen.push(sale);
      }
      known.add(sale.id);
    }

    if (newlySeen.length === 0) return;

    newlySeen.forEach((sale) => {
      showDesktopNotification(sale);
      playNotificationSound();
      toast({
        title: 'Nueva venta pendiente',
        description: `${sale.customer_phone} - $${sale.total.toFixed(2)}`,
      });
    });
  }, [pendingSalesQuery.data, toast]);

  // WebSocket updates
  useEffect(() => {
    const unsubscribeNew = onNewPendingSale(() => {
      void queryClient.invalidateQueries({ queryKey: ['pending-sales'] });
    });
    const unsubscribeConfirmed = onSaleConfirmed(() => {
      void queryClient.invalidateQueries({ queryKey: ['pending-sales'] });
    });

    return () => {
      unsubscribeNew();
      unsubscribeConfirmed();
    };
  }, [onNewPendingSale, onSaleConfirmed, queryClient]);

  const confirmSale = async (sale: PendingSale) => {
    try {
      await api.pendingSales.confirm(sale.id);
      toast({
        title: 'Venta confirmada',
        description: `Pedido ${sale.order_number ? `#${sale.order_number}` : sale.id} procesado.`,
      });
      setAction(null);
      await queryClient.invalidateQueries({ queryKey: ['pending-sales'] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error al confirmar';
      toast({ title: 'Error', description: message, variant: 'warning' });
    }
  };

  const cancelSale = async (sale: PendingSale) => {
    try {
      await api.pendingSales.cancel(sale.id);
      toast({
        title: 'Venta cancelada',
        description: `Pedido ${sale.order_number ? `#${sale.order_number}` : sale.id} cancelado.`,
      });
      setAction(null);
      await queryClient.invalidateQueries({ queryKey: ['pending-sales'] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error al cancelar';
      toast({ title: 'Error', description: message, variant: 'warning' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text">Ventas pendientes</h1>
          <p className="text-sm text-muted">
            Aprobación humana para pedidos del bot (polling + WebSocket).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={isConnected ? 'success' : 'outline'} className="gap-1">
            <Bell className="h-3 w-3" />
            {isConnected ? 'Tiempo real' : 'Sin WebSocket'}
          </Badge>

          <Button
            variant="outline"
            onClick={() => void pendingSalesQuery.refetch()}
            className="gap-2"
            disabled={pendingSalesQuery.isFetching}
          >
            <RefreshCw className={pendingSalesQuery.isFetching ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            Refrescar
          </Button>
        </div>
      </div>

      <div className="flex gap-2">
        <Button variant={timeFilter === 'all' ? 'default' : 'outline'} onClick={() => setTimeFilter('all')}>
          Todas
        </Button>
        <Button variant={timeFilter === '24h' ? 'default' : 'outline'} onClick={() => setTimeFilter('24h')}>
          Últimas 24h
        </Button>
        <Button variant={timeFilter === '48h' ? 'default' : 'outline'} onClick={() => setTimeFilter('48h')}>
          Últimas 48h
        </Button>
      </div>

      {pendingSalesQuery.isLoading ? (
        <div className="py-10 text-center text-sm text-muted">Cargando…</div>
      ) : pendingSalesQuery.isError ? (
        <EmptyState
          title="No se pudieron cargar ventas pendientes"
          description={pendingSalesQuery.error instanceof Error ? pendingSalesQuery.error.message : 'Error desconocido'}
          action={
            <Button variant="outline" onClick={() => void pendingSalesQuery.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : filteredSales.length === 0 ? (
        <EmptyState title="Sin ventas pendientes" description="No hay pedidos por aprobar en este momento." />
      ) : (
        <div className="grid gap-4">
          {filteredSales.map((sale) => (
            <Card key={sale.id} className="border-border/60">
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <span>{sale.order_number ? `#${sale.order_number}` : 'Pedido'}</span>
                      <Badge variant="warn">Pendiente</Badge>
                    </CardTitle>
                    <CardDescription className="mt-1 flex items-center gap-2">
                      <Clock className="h-3 w-3" />
                      {formatTimeAgo(sale.created_at)}
                    </CardDescription>
                  </div>
                  <Badge variant="warn" className="text-lg font-bold">
                    ${sale.total.toFixed(2)}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="rounded-lg bg-panel-2 p-3">
                  <h4 className="mb-2 text-sm font-medium text-muted">Productos</h4>
                  <ul className="space-y-1">
                    {sale.items.map((item, idx) => (
                      <li key={idx} className="flex justify-between text-sm">
                        <span>
                          {item.quantity}x {item.name}
                        </span>
                        <span className="font-medium">${(item.price * item.quantity).toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 border-t border-border pt-2 space-y-1">
                    <div className="flex justify-between text-sm">
                      <span>Subtotal</span>
                      <span>${sale.subtotal.toFixed(2)}</span>
                    </div>
                    {sale.shipping_cost > 0 ? (
                      <div className="flex justify-between text-sm">
                        <span>Envío</span>
                        <span>${sale.shipping_cost.toFixed(2)}</span>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-sm">
                  <div className="flex items-center gap-1">
                    <CreditCard className="h-4 w-4 text-muted" />
                    <span className="capitalize">{sale.payment_method}</span>
                  </div>
                  {sale.shipping_address ? (
                    <div className="flex items-center gap-1">
                      <MapPin className="h-4 w-4 text-muted" />
                      <span className="max-w-xs truncate">{sale.shipping_address}</span>
                    </div>
                  ) : null}
                </div>

                <div className="flex gap-3 pt-2">
                  <Button onClick={() => setAction({ type: 'confirm', sale })} className="flex-1 gap-2 bg-success hover:bg-success/90">
                    <CheckCircle className="h-4 w-4" />
                    Confirmar
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setAction({ type: 'cancel', sale })}
                    className="gap-2 border-danger text-danger hover:bg-danger hover:text-white"
                  >
                    <XCircle className="h-4 w-4" />
                    Cancelar
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal open={action !== null} onOpenChange={(open) => !open && setAction(null)}>
        <ModalContent className="w-full max-w-sm mx-auto">
          <ModalHeader>
            <ModalTitle>
              {action?.type === 'confirm' ? 'Confirmar venta' : 'Cancelar venta'}
            </ModalTitle>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-muted">
              {action?.type === 'confirm'
                ? 'Esto procesará la venta y descontará inventario.'
                : 'Esto marcará la venta como cancelada.'}
            </p>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setAction(null)}>
              Volver
            </Button>
            {action?.type === 'confirm' ? (
              <Button onClick={() => void confirmSale(action.sale)} className="bg-success hover:bg-success/90">
                Confirmar
              </Button>
            ) : (
              <Button onClick={() => void cancelSale(action!.sale)} className="bg-danger hover:bg-danger/90">
                Cancelar
              </Button>
            )}
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default PendingSalesPage;
