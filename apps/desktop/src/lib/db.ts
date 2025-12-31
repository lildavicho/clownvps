/**
 * DatabaseService - REST API Client for Neon PostgreSQL
 * 
 * Este servicio actúa como cliente para comunicarse con la API REST
 * que conecta a la base de datos Neon (PostgreSQL).
 * 
 * Patrón: Singleton
 */

// ============================================================================
// INTERFACES / TIPOS
// ============================================================================

/** Atributos JSONB de variantes de producto */
export interface VariantAttributes {
    color?: string;
    size?: string;
    flavor?: string;
    nicotine?: string;
    [key: string]: string | number | boolean | undefined;
}

/** Producto base */
export interface Product {
    id: string;
    tenant_id: string;
    name: string;
    description: string | null;
    active: boolean;
    created_at?: string;
    updated_at?: string;
}

/** Variante de producto */
export interface ProductVariant {
    id: string;
    product_id: string;
    sku: string | null;
    attributes: VariantAttributes;
    price: number;
    cost: number;
    active?: boolean;
    created_at?: string;
}

/** Producto con sus variantes */
export interface ProductWithVariants extends Product {
    variants: ProductVariant[];
}

/** Inventario por sucursal */
export interface Inventory {
    tenant_id: string;
    branch_id: string;
    variant_id: string;
    stock: number;
    updated_at?: string;
    // Datos relacionados (si se incluyen en la respuesta)
    variant?: ProductVariant;
    product?: Product;
}

/** Item de venta */
export interface SaleItem {
    sale_id?: string;
    variant_id: string;
    qty: number;
    price: number;
    line_total?: number;
}

/** Pago */
export interface Payment {
    sale_id?: string;
    method: 'cash' | 'card' | 'transfer' | 'other';
    amount: number;
    reference?: string | null;
}

/** Venta completa */
export interface Sale {
    id: string;
    tenant_id: string;
    branch_id?: string;
    customer_id: string | null;
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    status: 'pending' | 'completed' | 'cancelled' | 'refunded';
    created_at: string;
    updated_at?: string;
    items?: SaleItem[];
    payments?: Payment[];
}

/** Datos para crear una venta */
export interface CreateSaleData {
    tenant_id: string;
    branch_id: string;
    customer_id?: string | null;
    items: Array<{
        variant_id: string;
        qty: number;
        price: number;
    }>;
    payments: Array<{
        method: 'cash' | 'card' | 'transfer' | 'other';
        amount: number;
        reference?: string | null;
    }>;
    discount?: number;
    tax?: number;
}

/** Rango de fechas para reportes */
export interface DateRange {
    start_date: string; // ISO 8601 format: YYYY-MM-DD
    end_date: string;   // ISO 8601 format: YYYY-MM-DD
}

/** Reporte de ventas */
export interface SalesReport {
    total_sales: number;
    total_revenue: number;
    total_items_sold: number;
    sales: Sale[];
    by_date?: Array<{
        date: string;
        count: number;
        revenue: number;
    }>;
    by_payment_method?: Array<{
        method: string;
        count: number;
        total: number;
    }>;
}

/** Respuesta genérica de la API */
export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}

/** Configuración del DatabaseService */
export interface DatabaseServiceConfig {
    baseUrl: string;
    tenantId: string;
    branchId?: string;
    token?: string;
}

/** Error personalizado para operaciones de base de datos */
export class DatabaseError extends Error {
    public readonly statusCode: number;
    public readonly originalError?: unknown;

    constructor(message: string, statusCode: number = 500, originalError?: unknown) {
        super(message);
        this.name = 'DatabaseError';
        this.statusCode = statusCode;
        this.originalError = originalError;
        Object.setPrototypeOf(this, DatabaseError.prototype);
    }
}

// ============================================================================
// DATABASE SERVICE - SINGLETON
// ============================================================================

export class DatabaseService {
    private static instance: DatabaseService | null = null;

    private baseUrl: string;
    private tenantId: string;
    private branchId: string | undefined;
    private token: string | undefined;

    private constructor(config: DatabaseServiceConfig) {
        this.baseUrl = config.baseUrl.replace(/\/$/, ''); // Eliminar trailing slash
        this.tenantId = config.tenantId;
        this.branchId = config.branchId;
        this.token = config.token;
    }

    /**
     * Obtiene la instancia única del DatabaseService.
     * Debe llamarse primero con configuración para inicializar.
     */
    public static getInstance(config?: DatabaseServiceConfig): DatabaseService {
        if (!DatabaseService.instance) {
            if (!config) {
                throw new DatabaseError(
                    'DatabaseService no inicializado. Proporciona configuración en la primera llamada.',
                    500
                );
            }
            DatabaseService.instance = new DatabaseService(config);
        }
        return DatabaseService.instance;
    }

    /**
     * Reinicia la instancia (útil para testing o cambiar configuración)
     */
    public static resetInstance(): void {
        DatabaseService.instance = null;
    }

    /**
     * Actualiza la configuración de la instancia actual
     */
    public updateConfig(config: Partial<DatabaseServiceConfig>): void {
        if (config.baseUrl) {
            this.baseUrl = config.baseUrl.replace(/\/$/, '');
        }
        if (config.tenantId) {
            this.tenantId = config.tenantId;
        }
        if (config.branchId !== undefined) {
            this.branchId = config.branchId;
        }
        if (config.token !== undefined) {
            this.token = config.token;
        }
    }

    // ==========================================================================
    // MÉTODOS PRIVADOS
    // ==========================================================================

    /**
     * Realiza una petición HTTP con headers de autenticación
     */
    private async fetch<T>(
        endpoint: string,
        options: RequestInit = {}
    ): Promise<T> {
        const url = `${this.baseUrl}${endpoint}`;

        const headers = new Headers(options.headers);
        headers.set('Content-Type', 'application/json');
        headers.set('X-Tenant-ID', this.tenantId);

        if (this.branchId) {
            headers.set('X-Branch-ID', this.branchId);
        }

        if (this.token) {
            headers.set('Authorization', `Bearer ${this.token}`);
        }

        try {
            const response = await fetch(url, {
                ...options,
                headers,
            });

            if (!response.ok) {
                const errorText = await response.text();
                let errorMessage: string;

                try {
                    const errorJson = JSON.parse(errorText) as { error?: string; message?: string };
                    errorMessage = errorJson.error || errorJson.message || errorText;
                } catch {
                    errorMessage = errorText || `Error HTTP ${response.status}`;
                }

                throw new DatabaseError(errorMessage, response.status);
            }

            const data = await response.json() as ApiResponse<T>;

            if (data.success === false) {
                throw new DatabaseError(data.error || 'Error desconocido en la API', 400);
            }

            return data.data !== undefined ? data.data : (data as unknown as T);
        } catch (error) {
            if (error instanceof DatabaseError) {
                throw error;
            }

            throw new DatabaseError(
                error instanceof Error ? error.message : 'Error de conexión con la base de datos',
                503,
                error
            );
        }
    }

    // ==========================================================================
    // PRODUCTOS
    // ==========================================================================

    /**
     * Obtiene todos los productos activos con sus variantes
     */
    public async getProducts(): Promise<ProductWithVariants[]> {
        try {
            const products = await this.fetch<ProductWithVariants[]>(
                `/api/products?tenant_id=${this.tenantId}&active=true&include=variants`
            );

            return products.map(product => ({
                ...product,
                variants: product.variants || [],
            }));
        } catch (error) {
            console.error('[DatabaseService] Error al obtener productos:', error);
            throw error;
        }
    }

    /**
     * Obtiene un producto específico por ID
     */
    public async getProductById(productId: string): Promise<ProductWithVariants | null> {
        try {
            const product = await this.fetch<ProductWithVariants>(
                `/api/products/${productId}?include=variants`
            );
            return product;
        } catch (error) {
            if (error instanceof DatabaseError && error.statusCode === 404) {
                return null;
            }
            console.error('[DatabaseService] Error al obtener producto:', error);
            throw error;
        }
    }

    /**
     * Busca productos por nombre o SKU
     */
    public async searchProducts(query: string): Promise<ProductWithVariants[]> {
        try {
            const encodedQuery = encodeURIComponent(query);
            return await this.fetch<ProductWithVariants[]>(
                `/api/products/search?q=${encodedQuery}&tenant_id=${this.tenantId}&active=true&include=variants`
            );
        } catch (error) {
            console.error('[DatabaseService] Error al buscar productos:', error);
            throw error;
        }
    }

    // ==========================================================================
    // INVENTARIO
    // ==========================================================================

    /**
     * Obtiene el stock actual de todos los productos por sucursal
     */
    public async getInventory(branchId?: string): Promise<Inventory[]> {
        try {
            const branch = branchId || this.branchId;
            let endpoint = `/api/inventory?tenant_id=${this.tenantId}`;

            if (branch) {
                endpoint += `&branch_id=${branch}`;
            }

            return await this.fetch<Inventory[]>(endpoint);
        } catch (error) {
            console.error('[DatabaseService] Error al obtener inventario:', error);
            throw error;
        }
    }

    /**
     * Obtiene el stock de una variante específica
     */
    public async getVariantStock(variantId: string, branchId?: string): Promise<number> {
        try {
            const branch = branchId || this.branchId;
            if (!branch) {
                throw new DatabaseError('Se requiere branch_id para consultar stock', 400);
            }

            const result = await this.fetch<{ stock: number }>(
                `/api/inventory/${variantId}?branch_id=${branch}&tenant_id=${this.tenantId}`
            );

            return result.stock ?? 0;
        } catch (error) {
            if (error instanceof DatabaseError && error.statusCode === 404) {
                return 0;
            }
            console.error('[DatabaseService] Error al obtener stock de variante:', error);
            throw error;
        }
    }

    /**
     * Actualiza el stock de una variante (ajuste manual)
     */
    public async updateStock(
        variantId: string,
        newStock: number,
        branchId?: string,
        reason?: string
    ): Promise<Inventory> {
        try {
            const branch = branchId || this.branchId;
            if (!branch) {
                throw new DatabaseError('Se requiere branch_id para actualizar stock', 400);
            }

            return await this.fetch<Inventory>(`/api/inventory/${variantId}`, {
                method: 'PUT',
                body: JSON.stringify({
                    tenant_id: this.tenantId,
                    branch_id: branch,
                    stock: newStock,
                    reason: reason || 'Ajuste manual',
                }),
            });
        } catch (error) {
            console.error('[DatabaseService] Error al actualizar stock:', error);
            throw error;
        }
    }

    // ==========================================================================
    // VENTAS
    // ==========================================================================

    /**
     * Crea una nueva venta con items y actualiza el inventario (transaccional)
     */
    public async createSale(data: CreateSaleData): Promise<Sale> {
        try {
            // Validaciones básicas
            if (!data.items || data.items.length === 0) {
                throw new DatabaseError('La venta debe tener al menos un item', 400);
            }

            if (!data.payments || data.payments.length === 0) {
                throw new DatabaseError('La venta debe tener al menos un pago', 400);
            }

            // Calcular totales
            const subtotal = data.items.reduce(
                (sum, item) => sum + item.price * item.qty,
                0
            );
            const discount = data.discount || 0;
            const tax = data.tax || 0;
            const total = subtotal - discount + tax;

            // Validar que los pagos cubran el total
            const totalPaid = data.payments.reduce((sum, p) => sum + p.amount, 0);
            if (totalPaid < total) {
                throw new DatabaseError(
                    `El pago ($${totalPaid.toFixed(2)}) es menor al total ($${total.toFixed(2)})`,
                    400
                );
            }

            // Preparar datos para la API
            const saleData = {
                tenant_id: data.tenant_id || this.tenantId,
                branch_id: data.branch_id || this.branchId,
                customer_id: data.customer_id || null,
                subtotal,
                discount,
                tax,
                total,
                status: 'completed' as const,
                items: data.items.map(item => ({
                    variant_id: item.variant_id,
                    qty: item.qty,
                    price: item.price,
                    line_total: item.price * item.qty,
                })),
                payments: data.payments.map(payment => ({
                    method: payment.method,
                    amount: payment.amount,
                    reference: payment.reference || null,
                })),
            };

            // Enviar a la API (la transacción se maneja en el backend)
            const sale = await this.fetch<Sale>('/api/sales', {
                method: 'POST',
                body: JSON.stringify(saleData),
            });

            return sale;
        } catch (error) {
            console.error('[DatabaseService] Error al crear venta:', error);
            throw error;
        }
    }

    /**
     * Obtiene una venta por ID
     */
    public async getSaleById(saleId: string): Promise<Sale | null> {
        try {
            return await this.fetch<Sale>(
                `/api/sales/${saleId}?include=items,payments`
            );
        } catch (error) {
            if (error instanceof DatabaseError && error.statusCode === 404) {
                return null;
            }
            console.error('[DatabaseService] Error al obtener venta:', error);
            throw error;
        }
    }

    /**
     * Cancela una venta y restaura el inventario
     */
    public async cancelSale(saleId: string, reason?: string): Promise<Sale> {
        try {
            return await this.fetch<Sale>(`/api/sales/${saleId}/cancel`, {
                method: 'POST',
                body: JSON.stringify({
                    tenant_id: this.tenantId,
                    reason: reason || 'Cancelación solicitada',
                }),
            });
        } catch (error) {
            console.error('[DatabaseService] Error al cancelar venta:', error);
            throw error;
        }
    }

    // ==========================================================================
    // REPORTES
    // ==========================================================================

    /**
     * Obtiene reporte de ventas por rango de fechas
     */
    public async getReports(dateRange: DateRange): Promise<SalesReport> {
        try {
            // Validar formato de fechas
            const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
            if (!dateRegex.test(dateRange.start_date) || !dateRegex.test(dateRange.end_date)) {
                throw new DatabaseError(
                    'Las fechas deben estar en formato YYYY-MM-DD',
                    400
                );
            }

            // Validar que start_date <= end_date
            if (new Date(dateRange.start_date) > new Date(dateRange.end_date)) {
                throw new DatabaseError(
                    'La fecha de inicio no puede ser mayor que la fecha de fin',
                    400
                );
            }

            const params = new URLSearchParams({
                tenant_id: this.tenantId,
                start_date: dateRange.start_date,
                end_date: dateRange.end_date,
            });

            if (this.branchId) {
                params.set('branch_id', this.branchId);
            }

            return await this.fetch<SalesReport>(`/api/reports/sales?${params.toString()}`);
        } catch (error) {
            console.error('[DatabaseService] Error al obtener reportes:', error);
            throw error;
        }
    }

    /**
     * Obtiene resumen de ventas del día actual
     */
    public async getTodaySummary(): Promise<SalesReport> {
        const today = new Date().toISOString().split('T')[0] as string;
        return this.getReports({ start_date: today, end_date: today });
    }

    /**
     * Obtiene resumen de ventas del mes actual
     */
    public async getMonthSummary(): Promise<SalesReport> {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
            .toISOString()
            .split('T')[0] as string;
        const today = now.toISOString().split('T')[0] as string;

        return this.getReports({ start_date: startOfMonth, end_date: today });
    }

    // ==========================================================================
    // UTILIDADES
    // ==========================================================================

    /**
     * Verifica la conexión con la API
     */
    public async healthCheck(): Promise<boolean> {
        try {
            await this.fetch<{ status: string }>('/api/health');
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Obtiene información del tenant actual
     */
    public getTenantId(): string {
        return this.tenantId;
    }

    /**
     * Obtiene información del branch actual
     */
    public getBranchId(): string | undefined {
        return this.branchId;
    }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Inicializa el DatabaseService con la configuración del entorno
 */
export const initDatabaseService = (config: DatabaseServiceConfig): DatabaseService => {
    return DatabaseService.getInstance(config);
};

/**
 * Obtiene la instancia del DatabaseService (debe estar inicializado)
 */
export const getDbService = (): DatabaseService => {
    return DatabaseService.getInstance();
};

// ============================================================================
// DEFAULT EXPORT
// ============================================================================

export default DatabaseService;
