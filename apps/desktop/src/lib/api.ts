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
    customer_phone: string;
    subtotal: number;
    shipping: number;
    total: number;
    status: string;
    created_at: string;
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
    getAll: () => request<ApiResponse<Sale[]>>('/api/sales'),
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
    variant_id: string;
    stock: number;
    product_name: string;
    sku: string;
}

export const inventory = {
    getAll: () => request<ApiResponse<InventoryItem[]>>('/api/inventory'),
    updateStock: (variantId: string, data: { quantity: number; type: 'add' | 'subtract' | 'set'; reason?: string }) =>
        request<ApiResponse<void>>(`/api/inventory/${variantId}`, {
            method: 'PUT',
            body: data,
        }),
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
    customers,
    users,
    health,
};

export default api;
