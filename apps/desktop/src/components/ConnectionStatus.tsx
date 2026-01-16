/**
 * ConnectionStatus Component
 * Connection + sync indicator (offline-first).
 */

import { Check, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useOffline } from '@/hooks/useOffline';
import { useWebSocket } from '@/lib/websocket/client';
import { cn } from '@/lib/utils';

export function ConnectionStatus() {
  const { isOnline, pendingSync, pendingSales, pendingOperations, isSyncing, forceSync, formatLastSync } = useOffline();
  const { isConnected: wsConnected } = useWebSocket();

  const status: 'offline' | 'syncing' | 'pending' | 'online' = !isOnline
    ? 'offline'
    : isSyncing
      ? 'syncing'
      : pendingSync > 0
        ? 'pending'
        : 'online';

  const config = {
    online: { icon: <Cloud className="h-3 w-3" />, text: "En línea", variant: "success" as const },
    offline: { icon: <CloudOff className="h-3 w-3" />, text: "Sin conexión", variant: "danger" as const },
    syncing: { icon: <RefreshCw className="h-3 w-3 animate-spin" />, text: "Sincronizando", variant: "info" as const },
    pending: { icon: <Cloud className="h-3 w-3" />, text: `${pendingSync} pendientes`, variant: "warn" as const },
  }[status];

  const handleSync = async () => {
    if (!isOnline || isSyncing) return;
    await forceSync();
  };

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSync}
            disabled={!isOnline || isSyncing}
            className={cn('gap-2 px-2', !isOnline && 'opacity-70')}
          >
            <Badge variant={config.variant} className="gap-1 px-2 py-0.5">
              {config.icon}
              <span className="hidden sm:inline">{config.text}</span>
            </Badge>
            <div className={cn('h-2 w-2 rounded-full', wsConnected ? 'bg-success' : 'bg-muted')} />
            {status === 'online' ? <Check className="hidden h-3 w-3 text-muted sm:block" /> : null}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-muted">Internet</span>
              <span>{isOnline ? "En línea" : "Sin conexión"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">WebSocket</span>
              <span>{wsConnected ? "Conectado" : "Desconectado"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Última sincronización</span>
              <span>{formatLastSync()}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Ventas pendientes</span>
              <span>{pendingSales}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Operaciones pendientes</span>
              <span>{pendingOperations}</span>
            </div>
            <div className="pt-2 text-[11px] text-muted">
              Click para forzar sincronización manual.
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export default ConnectionStatus;
