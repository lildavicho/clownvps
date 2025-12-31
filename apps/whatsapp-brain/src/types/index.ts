/**
 * WhatsApp Brain TypeScript Interfaces
 */

// =============================================================================
// PRODUCT TYPES
// =============================================================================

export interface Product {
    id: string;
    name: string;
    description: string | null;
    variants?: ProductVariant[];
}

export interface ProductVariant {
    id: string;
    product_id: string;
    sku: string | null;
    attributes: VariantAttributes;
    price: number;
    stock: number;
}

export interface VariantAttributes {
    brand?: string;
    model?: string;
    flavor?: string;
    nicotine?: string;
    puffs?: number;
    [key: string]: string | number | boolean | undefined;
}

// =============================================================================
// SALE TYPES
// =============================================================================

export interface SaleItem {
    variant_id: string;
    qty: number;
    price: number;
}

export interface CreateSaleData {
    customer_phone: string;
    items: SaleItem[];
    payments: Array<{
        method: 'efectivo' | 'transferencia';
        amount: number;
    }>;
    shipping?: number;
    shipping_coords?: {
        lat: number;
        lon: number;
    };
}

export interface SaleResult {
    id: string;
    total: number;
    status: string;
    items: SaleItem[];
    created_at: string;
}

// =============================================================================
// SHIPPING TYPES
// =============================================================================

export interface ShippingInfo {
    distance_km: number;
    cost: number;
    estimated_time: string;
    within_range: boolean;
}

// =============================================================================
// CONVERSATION TYPES
// =============================================================================

export interface ConversationMessage {
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string;
    tool_call_id?: string;
    tool_calls?: ToolCall[];
}

export interface ToolCall {
    id: string;
    type: 'function';
    function: {
        name: string;
        arguments: string;
    };
}

export interface ConversationState {
    messages: ConversationMessage[];
    lastActivity: Date;
    pendingItems?: SaleItem[];
    pendingShipping?: ShippingInfo;
    customerLocation?: {
        lat: number;
        lon: number;
    };
}

// =============================================================================
// WEBHOOK TYPES
// =============================================================================

export interface EvolutionWebhook {
    event: string;
    instance: string;
    data?: {
        key?: {
            remoteJid?: string;
            fromMe?: boolean;
            id?: string;
        };
        pushName?: string;
        message?: {
            conversation?: string;
            extendedTextMessage?: {
                text?: string;
            };
            locationMessage?: {
                degreesLatitude?: number;
                degreesLongitude?: number;
            };
            audioMessage?: {
                url?: string;
                mimetype?: string;
                seconds?: number;
                ptt?: boolean; // Push-to-talk (voice note indicator)
            };
        };
    };
    // Alternative structure
    key?: {
        remoteJid?: string;
        fromMe?: boolean;
        id?: string;
    };
    message?: {
        conversation?: string;
        extendedTextMessage?: {
            text?: string;
        };
        locationMessage?: {
            degreesLatitude?: number;
            degreesLongitude?: number;
        };
        audioMessage?: {
            url?: string;
            mimetype?: string;
            seconds?: number;
            ptt?: boolean;
        };
    };
}

// =============================================================================
// TOOL TYPES
// =============================================================================

export interface ToolDefinition {
    type: 'function';
    function: {
        name: string;
        description: string;
        parameters: {
            type: 'object';
            properties: Record<string, unknown>;
            required?: string[];
        };
    };
}

export interface ToolResult {
    success: boolean;
    data?: unknown;
    error?: string;
}
