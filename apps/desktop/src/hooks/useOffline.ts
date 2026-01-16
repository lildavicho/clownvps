/**
 * useOffline Hook
 * React hook for offline status and sync management
 */

import { useState, useEffect, useCallback } from 'react';
import { getSyncStatus, forceSyncNow, SyncStatus, SyncResult } from '../lib/sync/syncEngine';
import { api } from '../lib/api';

interface UseOfflineResult {
    isOnline: boolean;
    lastSync: Date | null;
    pendingSync: number;
    pendingSales: number;
    pendingOperations: number;
    isSyncing: boolean;
    forceSync: () => Promise<SyncResult>;
    formatLastSync: () => string;
}

/**
 * Hook for managing offline status and sync
 */
export function useOffline(): UseOfflineResult {
    const [status, setStatus] = useState<SyncStatus>({
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
        lastSync: null,
        pendingSales: 0,
        pendingOperations: 0,
        isSyncing: false,
    });

    // Update status periodically
    useEffect(() => {
        const updateStatus = () => {
            setStatus(getSyncStatus());
        };

        // Initial update
        updateStatus();

        // Update every 5 seconds
        const intervalId = setInterval(updateStatus, 5000);

        // Ping API to validate real connectivity (not only navigator.onLine)
        const ping = async () => {
            try {
                await api.health.check();
                setStatus((prev) => ({ ...prev, isOnline: true }));
            } catch {
                setStatus((prev) => ({ ...prev, isOnline: false }));
            }
        };

        const pingIntervalId = setInterval(() => {
            void ping();
        }, 5000);

        // Listen for online/offline events
        const handleOnline = () => {
            setStatus(prev => ({ ...prev, isOnline: true }));
        };

        const handleOffline = () => {
            setStatus(prev => ({ ...prev, isOnline: false }));
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            clearInterval(intervalId);
            clearInterval(pingIntervalId);
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    // Force sync function
    const forceSync = useCallback(async (): Promise<SyncResult> => {
        setStatus(prev => ({ ...prev, isSyncing: true }));
        const result = await forceSyncNow();
        setStatus(getSyncStatus());
        return result;
    }, []);

    // Format last sync time
    const formatLastSync = useCallback((): string => {
        if (!status.lastSync) return 'Nunca';

        const now = Date.now();
        const diff = now - status.lastSync;
        const seconds = Math.floor(diff / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);

        if (seconds < 60) return 'Hace un momento';
        if (minutes < 60) return `Hace ${minutes} min`;
        if (hours < 24) return `Hace ${hours}h`;

        const date = new Date(status.lastSync);
        return date.toLocaleDateString('es-EC', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    }, [status.lastSync]);

    return {
        isOnline: status.isOnline,
        lastSync: status.lastSync ? new Date(status.lastSync) : null,
        pendingSync: status.pendingSales + status.pendingOperations,
        pendingSales: status.pendingSales,
        pendingOperations: status.pendingOperations,
        isSyncing: status.isSyncing,
        forceSync,
        formatLastSync,
    };
}

export default useOffline;
