/**
 * API Client for ClownVPS Desktop App
 * Communicates with the REST API
 */

import { getSessionContext } from '@/sync/session';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

interface ApiResponse<T> {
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

/**
 * Base fetch wrapper with error handling
 */
async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, headers = {} } = options;

    const session = getSessionContext();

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

    const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || data.message || 'Error en la solicitud');
    }

    return data;
}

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
    updateStock: (variantId: string, stock: number) => request<ApiResponse<void>>(`/api/inventory/${variantId}`, {
        method: 'PATCH',
        body: { stock },
    }),
};

// ============================================================================
// HEALTH
// ============================================================================

export const health = {
    check: () => request<{ status: string; database: string }>('/health'),
};

// Export as namespace
export const api = {
    products,
    pendingSales,
    sales,
    inventory,
    health,
};

export default api;
