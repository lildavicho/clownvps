/**
 * ClownVPS API - TypeScript Interfaces
 */

// =============================================================================
// PRODUCT TYPES
// =============================================================================

export interface Product {
    id: string;
    tenant_id: string;
    name: string;
    description: string | null;
    active: boolean;
    created_at: string;
    variants?: ProductVariant[];
}

export interface ProductVariant {
    id: string;
    tenant_id: string;
    product_id: string;
    sku: string | null;
    attributes: VariantAttributes;
    price: number;
    cost: number;
    image_url?: string | null;
    active: boolean;
}

export interface VariantAttributes {
    brand?: string;
    model?: string;
    flavor?: string;
    nicotine?: string;
    puffs?: number;
    [key: string]: string | number | boolean | undefined;
}

export interface CreateProductDTO {
    name: string;
    description?: string;
    variant: {
        sku?: string;
        attributes: VariantAttributes;
        price: number;
        cost?: number;
        image_url?: string;
    };
    stock?: number;
}

// =============================================================================
// INVENTORY TYPES
// =============================================================================

export interface InventoryItem {
    tenant_id: string;
    branch_id: string;
    variant_id: string;
    stock: number;
    updated_at: string;
    // Joined data
    product_name?: string;
    variant_sku?: string;
    variant_attributes?: VariantAttributes;
    price?: number;
}

export interface UpdateInventoryDTO {
    quantity: number;
    reason?: string;
}

export interface StockCheckItem {
    variantId: string;
    qty: number;
}

// =============================================================================
// SALES TYPES
// =============================================================================

export interface Sale {
    id: string;
    tenant_id: string;
    branch_id: string;
    customer_id: string | null;
    customer_phone: string | null;
    subtotal: number;
    discount: number;
    tax: number;
    shipping: number;
    total: number;
    status: 'paid' | 'pending' | 'cancelled';
    created_at: string;
    items?: SaleItem[];
    payments?: Payment[];
}

export interface SaleItem {
    id: string;
    sale_id: string;
    variant_id: string;
    qty: number;
    price: number;
    line_total: number;
    // Joined
    product_name?: string;
    variant_sku?: string;
}

export interface Payment {
    id: string;
    sale_id: string;
    method: 'efectivo' | 'transferencia' | 'tarjeta';
    amount: number;
    reference: string | null;
    created_at: string;
}

export interface CreateSaleDTO {
    customer_phone?: string;
    items: Array<{
        variant_id: string;
        qty: number;
        price: number;
    }>;
    payments: Array<{
        method: 'efectivo' | 'transferencia' | 'tarjeta';
        amount: number;
        reference?: string;
    }>;
    discount?: number;
    tax?: number;
    shipping?: number;
}

// =============================================================================
// REPORT TYPES
// =============================================================================

export interface SalesReport {
    total_sales: number;
    total_revenue: number;
    avg_ticket: number;
    total_items_sold: number;
    top_products: Array<{
        product_name: string;
        variant_sku: string;
        total_qty: number;
        total_revenue: number;
    }>;
    sales_by_method: Array<{
        method: string;
        count: number;
        total: number;
    }>;
    sales_by_date?: Array<{
        date: string;
        count: number;
        revenue: number;
    }>;
}

export interface ReportFilters {
    from: string;
    to: string;
}

// =============================================================================
// API RESPONSE TYPES
// =============================================================================

export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}

export interface PaginatedResponse<T> {
    success: boolean;
    data: T[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
    };
}

// =============================================================================
// ERROR TYPES
// =============================================================================

export class ApiError extends Error {
    constructor(
        message: string,
        public statusCode: number = 500,
        public code?: string
    ) {
        super(message);
        this.name = 'ApiError';
        Object.setPrototypeOf(this, ApiError.prototype);
    }
}

export class ValidationError extends ApiError {
    constructor(message: string, public details?: unknown) {
        super(message, 400, 'VALIDATION_ERROR');
        this.name = 'ValidationError';
    }
}

export class NotFoundError extends ApiError {
    constructor(resource: string) {
        super(`${resource} not found`, 404, 'NOT_FOUND');
        this.name = 'NotFoundError';
    }
}

export class ConflictError extends ApiError {
    constructor(message: string) {
        super(message, 409, 'CONFLICT');
        this.name = 'ConflictError';
    }
}
