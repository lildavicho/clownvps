/**
 * API Client for ClownVPS Desktop App
 * Communicates with the REST API
 */

import { getSessionContext } from '@/sync/session';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');

export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
    count?: number;
}

export interface PaginatedResponse<T> {
    success: boolean;
    data?: T[];
    error?: string;
    message?: string;
    meta?: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
    };
}

interface RequestOptions {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
    body?: unknown;
    headers?: Record<string, string>;
}

export class ApiRequestError extends Error {
    public readonly status: number;
    public readonly data: unknown;

    constructor(message: string, status: number, data: unknown) {
        super(message);
        this.name = 'ApiRequestError';
        this.status = status;
        this.data = data;
    }
}

function dispatchUnauthorized(): void {
    try {
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    } catch {
        // ignore
    }
}

function parseJsonSafely(text: string): unknown {
    if (!text) return null;
    try {
        return JSON.parse(text) as unknown;
    } catch {
        return text;
    }
}

function extractErrorMessage(data: unknown): string | null {
    if (!data) return null;
    if (typeof data === 'string') return data;
    if (typeof data !== 'object') return null;
    const obj = data as Record<string, unknown>;
    if (typeof obj.error === 'string' && obj.error.trim()) return obj.error;
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
    return null;
}

/**
 * Base fetch wrapper with error handling
 */
async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, headers = {} } = options;

    const session = getSessionContext();
    const url = `${API_BASE_URL}${endpoint}`;

    const config: RequestInit = {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...headers,
        },
    };

    if (session.token) {
        (config.headers as Record<string, string>)['Authorization'] = `Bearer ${session.token}`;
    }
    if (session.branchId) {
        (config.headers as Record<string, string>)['x-branch-id'] = session.branchId;
    }

    if (body) {
        config.body = JSON.stringify(body);
    }

    let response: Response;
    try {
        response = await fetch(url, config);
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        throw new ApiRequestError(
            `Error de conexion. Verifica que la API este corriendo en ${API_BASE_URL}`,
            0,
            { error: message, url }
        );
    }
    const text = await response.text().catch(() => '');
    const data = parseJsonSafely(text);

    if (!response.ok) {
        if (response.status === 401) {
            dispatchUnauthorized();
        }
        const message = extractErrorMessage(data) || `HTTP ${response.status}`;
        throw new ApiRequestError(message, response.status, data);
    }

    return data as T;
}

// ============================================================================
// AUTH
// ============================================================================

export type AuthLoginResponse =
    | {
          success: true;
          token: string;
          user: {
              id: string;
              email: string;
              full_name?: string | null;
              tenant_id: string;
              branch_id?: string | null;
              role: string;
              permissions: string[];
          };
      }
    | {
          success: false;
          error: string;
          tenants?: Array<{ tenant_id: string; role: string; branch_id: string | null }>;
      };

export const auth = {
    login: (data: { email: string; password: string; tenant_id?: string; branch_id?: string }) =>
        request<AuthLoginResponse>('/api/auth/login', { method: 'POST', body: data }),
};

// ============================================================================
// PRODUCTS
// ============================================================================

export interface Product {
    id: string;
    name: string;
    description?: string;
    active: boolean;
    variants?: ProductVariant[];
}

export interface ProductVariant {
    id: string;
    product_id: string;
    sku: string;
    attributes: {
        brand?: string;
        model?: string;
        flavor?: string;
        nicotine?: string;
        puffs?: number;
    };
    image_url?: string | null;
    price: number;
    cost?: number;
    stock?: number;
    active: boolean;
}

export interface CreateProductData {
    name: string;
    brand: string;
    model?: string;
    flavor: string;
    nicotine: string;
    puffs: number;
    price: number;
    cost: number;
    stock: number;
    image_url: string;
}

export const products = {
    getAll: () => request<ApiResponse<Product[]>>('/api/products'),
    getById: (id: string) => request<ApiResponse<Product>>(`/api/products/${id}`),
    search: (query: string) => request<ApiResponse<Product[]>>(`/api/products?q=${encodeURIComponent(query)}`),
    create: (data: CreateProductData) => request<ApiResponse<Product>>('/api/products', {
        method: 'POST',
        body: data,
    }),
    update: (id: string, data: Partial<CreateProductData>) => request<ApiResponse<Product>>(`/api/products/${id}`, {
        method: 'PUT',
        body: data,
    }),
    delete: (id: string) => request<ApiResponse<void>>(`/api/products/${id}`, {
        method: 'DELETE',
    }),
};

// ============================================================================
// PENDING SALES
// ============================================================================

export interface PendingSaleItem {
    variant_id: string;
    quantity: number;
    name: string;
    price: number;
}

export interface PendingSale {
    id: string;
    order_number?: string;
    customer_phone: string;
    customer_name?: string;
    items: PendingSaleItem[];
    subtotal: number;
    shipping_cost: number;
    shipping_address?: string;
    shipping_coords?: { lat: number; lon: number };
    total: number;
    payment_method: string;
    status: 'pending' | 'confirmed' | 'cancelled';
    created_at: string;
    confirmed_at?: string;
}

export const pendingSales = {
    getAll: (params?: { status?: string; limit?: number }) => {
        const search = new URLSearchParams();
        if (params?.status) search.set('status', params.status);
        if (params?.limit) search.set('limit', String(params.limit));
        const qs = search.toString();
        return request<ApiResponse<PendingSale[]>>(`/api/pending-sales${qs ? `?${qs}` : ''}`);
    },
    confirm: (id: string, body?: { confirmed_by?: string; notes?: string }) =>
        request<ApiResponse<{ sale_id: string }>>(`/api/pending-sales/${id}/confirm`, {
            method: 'POST',
            body: body ?? {},
        }),
    cancel: (id: string, body?: { reason?: string }) =>
        request<ApiResponse<void>>(`/api/pending-sales/${id}/cancel`, {
            method: 'POST',
            body: body ?? {},
        }),
};

// ============================================================================
// SALES
// ============================================================================

export interface Sale {
    id: string;
    tenant_id?: string;
    branch_id?: string;
    customer_id?: string | null;
    customer_phone: string | null;
    subtotal: number;
    discount?: number;
    tax?: number;
    shipping: number;
    total: number;
    status: string;
    created_at: string;
    items?: Array<{
        id?: string;
        sale_id?: string;
        variant_id: string;
        qty: number;
        price: number;
        line_total: number;
        product_name?: string;
        variant_sku?: string;
    }>;
    payments?: Array<{
        id?: string;
        sale_id?: string;
        method: string;
        amount: number;
        reference?: string | null;
        created_at?: string;
    }>;
}

export interface CreateSaleItem {
    variant_id: string;
    qty: number;
    price: number;
}

export interface CreatePayment {
    method: 'efectivo' | 'transferencia' | 'tarjeta';
    amount: number;
    reference?: string;
}

export interface CreateSaleData {
    customer_phone?: string;
    items: CreateSaleItem[];
    payments: CreatePayment[];
    discount?: number;
    tax?: number;
    shipping?: number;
}

export const sales = {
    getAll: (params?: { page?: number; limit?: number; status?: string; from?: string; to?: string }) => {
        const search = new URLSearchParams();
        if (typeof params?.page === 'number') search.set('page', String(params.page));
        if (typeof params?.limit === 'number') search.set('limit', String(params.limit));
        if (params?.status) search.set('status', params.status);
        if (params?.from) search.set('from', params.from);
        if (params?.to) search.set('to', params.to);
        const qs = search.toString();
        return request<PaginatedResponse<Sale>>(`/api/sales${qs ? `?${qs}` : ''}`);
    },
    getById: (id: string) => request<ApiResponse<Sale>>(`/api/sales/${id}`),
    create: (data: unknown) => request<ApiResponse<Sale>>('/api/sales', {
        method: 'POST',
        body: data,
    }),
};

// ============================================================================
// INVENTORY
// ============================================================================

export interface InventoryItem {
    tenant_id: string;
    branch_id: string;
    variant_id: string;
    stock: number;
    updated_at: string;
    product_name: string;
    variant_sku: string | null;
    variant_attributes?: Record<string, unknown> | null;
    price?: number | null;
}

export const inventory = {
    getAll: (params?: { branch_id?: string; variant_id?: string; low_stock?: boolean }) => {
        const search = new URLSearchParams();
        if (params?.branch_id) search.set('branch_id', params.branch_id);
        if (params?.variant_id) search.set('variant_id', params.variant_id);
        if (typeof params?.low_stock === 'boolean') search.set('low_stock', params.low_stock ? 'true' : 'false');
        const qs = search.toString();
        return request<ApiResponse<InventoryItem[]>>(`/api/inventory${qs ? `?${qs}` : ''}`);
    },
    updateStock: (
        variantId: string,
        data: { quantity: number; type: 'add' | 'subtract' | 'set'; reason?: string },
        options?: { branchId?: string }
    ) =>
        request<ApiResponse<void>>(`/api/inventory/${variantId}`, {
            method: 'PUT',
            body: data,
            headers: options?.branchId ? { 'x-branch-id': options.branchId } : undefined,
        }),
};

// ============================================================================
// REPORTS
// ============================================================================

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
    sales_by_date?: Array<Record<string, unknown>>;
}

export interface DashboardSummary {
    today: SalesReport;
    month: SalesReport;
    lowStockCount: number;
}

export const reports = {
    dashboard: () => request<ApiResponse<DashboardSummary>>('/api/reports/dashboard'),
    sales: (params: { from: string; to: string }) =>
        request<ApiResponse<SalesReport>>(`/api/reports/sales?from=${encodeURIComponent(params.from)}&to=${encodeURIComponent(params.to)}`),
    topProducts: (params: { from: string; to: string; limit?: number }) => {
        const search = new URLSearchParams({ from: params.from, to: params.to });
        if (typeof params.limit === 'number') search.set('limit', String(params.limit));
        return request<
            ApiResponse<Array<{ product_name: string; variant_sku: string; quantity_sold: number; revenue: number }>>
        >(`/api/reports/top-products?${search.toString()}`);
    },
    inventoryValue: (params?: { branch_id?: string }) => {
        const search = new URLSearchParams();
        if (params?.branch_id) search.set('branch_id', params.branch_id);
        const qs = search.toString();
        return request<ApiResponse<{ total_value: number; total_items: number }>>(`/api/reports/inventory-value${qs ? `?${qs}` : ''}`);
    },
};

// ============================================================================
// CATEGORIES (product groups)
// ============================================================================

export interface Category {
    id: string;
    name: string;
    description: string | null;
    color_index: number;
    product_count: number;
    created_at: string;
    updated_at?: string;
}

export const categories = {
    list: () => request<ApiResponse<Category[]>>('/api/categories'),
    create: (data: { name: string; description?: string; color_index?: number }) =>
        request<ApiResponse<Category>>('/api/categories', { method: 'POST', body: data }),
    update: (id: string, data: { name?: string; description?: string; color_index?: number }) =>
        request<ApiResponse<Category>>(`/api/categories/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => request<ApiResponse<void>>(`/api/categories/${id}`, { method: 'DELETE' }),
};

// ============================================================================
// BRANCHES
// ============================================================================

export interface Branch {
    id: string;
    tenant_id: string;
    name: string;
}

export const branches = {
    list: () => request<ApiResponse<Branch[]>>('/api/branches'),
};

// ============================================================================
// INVENTORY MOVEMENTS
// ============================================================================

export interface InventoryMovement {
    id: string;
    tenant_id: string;
    branch_id: string;
    variant_id: string;
    type: string;
    qty: number;
    ref_type: string | null;
    ref_id: string | null;
    created_at: string;
    product_name: string;
    variant_sku: string | null;
}

export const inventoryMovements = {
    list: (params?: { branch_id?: string; variant_id?: string; limit?: number }) => {
        const search = new URLSearchParams();
        if (params?.branch_id) search.set('branch_id', params.branch_id);
        if (params?.variant_id) search.set('variant_id', params.variant_id);
        if (typeof params?.limit === 'number') search.set('limit', String(params.limit));
        const qs = search.toString();
        return request<ApiResponse<InventoryMovement[]>>(`/api/inventory/movements${qs ? `?${qs}` : ''}`);
    },
};

// ============================================================================
// CUSTOMERS
// ============================================================================

export interface Customer {
    id: string;
    tenant_id: string;
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
}

export interface CreateCustomerData {
    name: string;
    phone?: string;
    email?: string;
    address?: string;
}

export const customers = {
    list: (params?: { search?: string; limit?: number; offset?: number }) => {
        const search = new URLSearchParams();
        if (params?.search) search.set('search', params.search);
        if (typeof params?.limit === 'number') search.set('limit', String(params.limit));
        if (typeof params?.offset === 'number') search.set('offset', String(params.offset));
        const qs = search.toString();
        return request<ApiResponse<Customer[]>>(`/api/customers${qs ? `?${qs}` : ''}`);
    },
    create: (data: CreateCustomerData) => request<ApiResponse<Customer>>('/api/customers', { method: 'POST', body: data }),
    update: (id: string, data: Partial<CreateCustomerData>) =>
        request<ApiResponse<Customer>>(`/api/customers/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => request<ApiResponse<void>>(`/api/customers/${id}`, { method: 'DELETE' }),
};

// ============================================================================
// USERS
// ============================================================================

export interface TenantUser {
    id: string;
    email: string;
    full_name: string | null;
    is_active: boolean;
    role: string;
    branch_id: string | null;
}

export interface CreateTenantUserData {
    email: string;
    password: string;
    full_name?: string;
    role: string;
    branch_id?: string;
}

export const users = {
    list: () => request<ApiResponse<TenantUser[]>>('/api/users'),
    create: (data: CreateTenantUserData) => request<ApiResponse<TenantUser>>('/api/users', { method: 'POST', body: data }),
    update: (id: string, data: { full_name?: string; is_active?: boolean }) =>
        request<ApiResponse<TenantUser>>(`/api/users/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => request<ApiResponse<void>>(`/api/users/${id}`, { method: 'DELETE' }),
    updateRole: (id: string, role: string) =>
        request<ApiResponse<void>>(`/api/users/${id}/role`, { method: 'PUT', body: { role } }),
    setPermission: (id: string, data: { permission_slug: string; granted: boolean }) =>
        request<ApiResponse<void>>(`/api/users/${id}/permissions`, { method: 'POST', body: data }),
};

// ============================================================================
// HEALTH
// ============================================================================

export const health = {
    check: () => request<{ status: string; database: string }>('/health'),
};

// Export as namespace
export const api = {
    auth,
    products,
    pendingSales,
    sales,
    inventory,
    reports,
    categories,
    branches,
    inventoryMovements,
    customers,
    users,
    health,
};

export default api;
