/**
 * React Query Hooks for API Integration
 * 
 * Custom hooks that wrap the DatabaseService for use with @tanstack/react-query
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getDbService,
    ProductWithVariants,
    Inventory,
    Sale,
    CreateSaleData,
    SalesReport,
    DateRange,
} from '@/lib/db';
import { useToast } from '@/components/ui/toast';

// =============================================================================
// QUERY KEYS
// =============================================================================

export const queryKeys = {
    products: ['products'] as const,
    product: (id: string) => ['products', id] as const,
    inventory: (branchId?: string) => ['inventory', branchId] as const,
    sales: ['sales'] as const,
    sale: (id: string) => ['sales', id] as const,
    reports: (startDate: string, endDate: string) => ['reports', startDate, endDate] as const,
    todayReport: ['reports', 'today'] as const,
    monthReport: ['reports', 'month'] as const,
    dashboardSummary: ['dashboard', 'summary'] as const,
};

// =============================================================================
// PRODUCTS HOOKS
// =============================================================================

/**
 * Hook to fetch all active products with variants
 */
export function useProducts(options?: { enabled?: boolean; refetchInterval?: number }) {
    const { toast } = useToast();

    return useQuery({
        queryKey: queryKeys.products,
        queryFn: async () => {
            const db = getDbService();
            return db.getProducts();
        },
        refetchInterval: options?.refetchInterval ?? 30000, // 30 seconds default
        enabled: options?.enabled ?? true,
        staleTime: 5000,
        retry: 2,
    });
}

/**
 * Hook to fetch a single product by ID
 */
export function useProduct(productId: string, options?: { enabled?: boolean }) {
    return useQuery({
        queryKey: queryKeys.product(productId),
        queryFn: async () => {
            const db = getDbService();
            return db.getProductById(productId);
        },
        enabled: options?.enabled ?? !!productId,
        staleTime: 10000,
    });
}

/**
 * Hook to search products
 */
export function useProductSearch(query: string, options?: { enabled?: boolean }) {
    return useQuery({
        queryKey: ['products', 'search', query],
        queryFn: async () => {
            const db = getDbService();
            return db.searchProducts(query);
        },
        enabled: (options?.enabled ?? true) && query.length >= 2,
        staleTime: 5000,
    });
}

// =============================================================================
// INVENTORY HOOKS
// =============================================================================

/**
 * Hook to fetch inventory levels
 */
export function useInventory(branchId?: string, options?: { enabled?: boolean; refetchInterval?: number }) {
    return useQuery({
        queryKey: queryKeys.inventory(branchId),
        queryFn: async () => {
            const db = getDbService();
            return db.getInventory(branchId);
        },
        refetchInterval: options?.refetchInterval ?? 30000,
        enabled: options?.enabled ?? true,
        staleTime: 5000,
        retry: 2,
    });
}

/**
 * Hook to update stock
 */
export function useUpdateStock() {
    const queryClient = useQueryClient();
    const { toast } = useToast();

    return useMutation({
        mutationFn: async ({
            variantId,
            newStock,
            branchId,
            reason
        }: {
            variantId: string;
            newStock: number;
            branchId?: string;
            reason?: string
        }) => {
            const db = getDbService();
            return db.updateStock(variantId, newStock, branchId, reason);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['inventory'] });
            toast({
                title: 'Stock actualizado',
                description: 'El inventario se ha actualizado correctamente',
            });
        },
        onError: (error: Error) => {
            toast({
                title: 'Error al actualizar stock',
                description: error.message,
                variant: 'warning',
            });
        },
    });
}

// =============================================================================
// SALES HOOKS
// =============================================================================

/**
 * Hook to create a new sale
 */
export function useCreateSale() {
    const queryClient = useQueryClient();
    const { toast } = useToast();

    return useMutation({
        mutationFn: async (data: CreateSaleData) => {
            const db = getDbService();
            return db.createSale(data);
        },
        onSuccess: (sale: Sale) => {
            // Invalidate related queries
            queryClient.invalidateQueries({ queryKey: ['sales'] });
            queryClient.invalidateQueries({ queryKey: ['inventory'] });
            queryClient.invalidateQueries({ queryKey: ['reports'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });

            toast({
                title: 'Venta registrada',
                description: `Venta #${sale.id.slice(0, 8)} por $${sale.total.toFixed(2)}`,
            });
        },
        onError: (error: Error) => {
            toast({
                title: 'Error al crear venta',
                description: error.message,
                variant: 'warning',
            });
        },
    });
}

/**
 * Hook to get sale by ID
 */
export function useSale(saleId: string, options?: { enabled?: boolean }) {
    return useQuery({
        queryKey: queryKeys.sale(saleId),
        queryFn: async () => {
            const db = getDbService();
            return db.getSaleById(saleId);
        },
        enabled: (options?.enabled ?? true) && !!saleId,
    });
}

/**
 * Hook to cancel a sale
 */
export function useCancelSale() {
    const queryClient = useQueryClient();
    const { toast } = useToast();

    return useMutation({
        mutationFn: async ({ saleId, reason }: { saleId: string; reason?: string }) => {
            const db = getDbService();
            return db.cancelSale(saleId, reason);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['sales'] });
            queryClient.invalidateQueries({ queryKey: ['inventory'] });
            queryClient.invalidateQueries({ queryKey: ['reports'] });

            toast({
                title: 'Venta cancelada',
                description: 'La venta ha sido cancelada y el inventario restaurado',
            });
        },
        onError: (error: Error) => {
            toast({
                title: 'Error al cancelar venta',
                description: error.message,
                variant: 'warning',
            });
        },
    });
}

// =============================================================================
// REPORTS HOOKS
// =============================================================================

/**
 * Hook to fetch sales report by date range
 */
export function useReports(dateRange: DateRange, options?: { enabled?: boolean; refetchInterval?: number }) {
    return useQuery({
        queryKey: queryKeys.reports(dateRange.start_date, dateRange.end_date),
        queryFn: async () => {
            const db = getDbService();
            return db.getReports(dateRange);
        },
        refetchInterval: options?.refetchInterval ?? 60000, // 1 minute
        enabled: options?.enabled ?? true,
        staleTime: 30000,
        retry: 2,
    });
}

/**
 * Hook to get today's summary
 */
export function useTodaySummary(options?: { enabled?: boolean; refetchInterval?: number }) {
    return useQuery({
        queryKey: queryKeys.todayReport,
        queryFn: async () => {
            const db = getDbService();
            return db.getTodaySummary();
        },
        refetchInterval: options?.refetchInterval ?? 30000,
        enabled: options?.enabled ?? true,
        staleTime: 10000,
    });
}

/**
 * Hook to get month summary
 */
export function useMonthSummary(options?: { enabled?: boolean }) {
    return useQuery({
        queryKey: queryKeys.monthReport,
        queryFn: async () => {
            const db = getDbService();
            return db.getMonthSummary();
        },
        staleTime: 60000,
        enabled: options?.enabled ?? true,
    });
}

// =============================================================================
// DASHBOARD HOOKS
// =============================================================================

/**
 * Combined hook for dashboard data
 */
export function useDashboardData(options?: { enabled?: boolean; refetchInterval?: number }) {
    const todayQuery = useTodaySummary({
        enabled: options?.enabled,
        refetchInterval: options?.refetchInterval
    });

    const inventoryQuery = useInventory(undefined, {
        enabled: options?.enabled,
        refetchInterval: options?.refetchInterval
    });

    return {
        todaySummary: todayQuery.data,
        inventory: inventoryQuery.data,
        isLoading: todayQuery.isLoading || inventoryQuery.isLoading,
        isError: todayQuery.isError || inventoryQuery.isError,
        error: todayQuery.error || inventoryQuery.error,
        refetch: () => {
            todayQuery.refetch();
            inventoryQuery.refetch();
        },
    };
}

// =============================================================================
// UTILITY HOOKS
// =============================================================================

/**
 * Hook to check API health
 */
export function useHealthCheck() {
    return useQuery({
        queryKey: ['health'],
        queryFn: async () => {
            const db = getDbService();
            return db.healthCheck();
        },
        refetchInterval: 60000,
        retry: 1,
    });
}

// =============================================================================
// SKELETON LOADING CSS CLASSES
// =============================================================================

/**
 * CSS classes for skeleton loading states
 * Use these in your components: className={SKELETON_CLASSES.card}
 */
export const SKELETON_CLASSES = {
    card: 'animate-pulse rounded-xl border border-border bg-panel p-4',
    row: 'animate-pulse',
    cell: 'p-3',
    text: 'h-4 rounded bg-panel-2',
    textSmall: 'h-3 rounded bg-panel-2',
    textLarge: 'h-8 rounded bg-panel-2',
} as const;

