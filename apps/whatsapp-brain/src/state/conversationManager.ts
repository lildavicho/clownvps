/**
 * Conversation State Manager
 * Stores conversation history per user in memory
 */

import { ConversationState, ConversationMessage } from '../types/index.js';

const MAX_HISTORY_LENGTH = 20;
const CONVERSATION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

// In-memory storage (use Redis in production)
const conversations = new Map<string, ConversationState>();

/**
 * Get conversation state for a phone number
 */
export function get(phoneNumber: string): ConversationState | undefined {
    const state = conversations.get(phoneNumber);

    if (state) {
        // Check if conversation has expired
        const elapsed = Date.now() - state.lastActivity.getTime();
        if (elapsed > CONVERSATION_TIMEOUT_MS) {
            console.log(`[Conversation] Session expired for ${phoneNumber}`);
            conversations.delete(phoneNumber);
            return undefined;
        }
    }

    return state;
}

/**
 * Get just the messages array
 */
export function getMessages(phoneNumber: string): ConversationMessage[] {
    const state = get(phoneNumber);
    return state?.messages || [];
}

/**
 * Update conversation state
 */
export function update(
    phoneNumber: string,
    messages: ConversationMessage[],
    additionalData?: Partial<ConversationState>
): void {
    // Limit history length
    const trimmedMessages = messages.slice(-MAX_HISTORY_LENGTH);

    const existingState = conversations.get(phoneNumber);

    conversations.set(phoneNumber, {
        messages: trimmedMessages,
        lastActivity: new Date(),
        pendingItems: additionalData?.pendingItems || existingState?.pendingItems,
        pendingShipping: additionalData?.pendingShipping || existingState?.pendingShipping,
        customerLocation: additionalData?.customerLocation || existingState?.customerLocation,
    });

    console.log(`[Conversation] Updated for ${phoneNumber}: ${trimmedMessages.length} messages`);
}

/**
 * Clear conversation for a phone number
 */
export function clear(phoneNumber: string): void {
    conversations.delete(phoneNumber);
    console.log(`[Conversation] Cleared for ${phoneNumber}`);
}

/**
 * Get pending sale items for a user
 */
export function getPendingItems(phoneNumber: string): ConversationState['pendingItems'] {
    return get(phoneNumber)?.pendingItems;
}

/**
 * Set pending sale items
 */
export function setPendingItems(
    phoneNumber: string,
    items: NonNullable<ConversationState['pendingItems']>
): void {
    const state = get(phoneNumber) || { messages: [], lastActivity: new Date() };
    state.pendingItems = items;
    state.lastActivity = new Date();
    conversations.set(phoneNumber, state);
}

/**
 * Set customer location
 */
export function setCustomerLocation(phoneNumber: string, lat: number, lon: number): void {
    const state = get(phoneNumber) || { messages: [], lastActivity: new Date() };
    state.customerLocation = { lat, lon };
    state.lastActivity = new Date();
    conversations.set(phoneNumber, state);
}

/**
 * Get all active conversations count
 */
export function getActiveCount(): number {
    // Clean up expired conversations first
    const now = Date.now();
    for (const [phone, state] of conversations.entries()) {
        if (now - state.lastActivity.getTime() > CONVERSATION_TIMEOUT_MS) {
            conversations.delete(phone);
        }
    }
    return conversations.size;
}

/**
 * Clear all conversations (for testing/reset)
 */
export function clearAll(): void {
    conversations.clear();
    console.log('[Conversation] All conversations cleared');
}

export const conversationManager = {
    get,
    getMessages,
    update,
    clear,
    getPendingItems,
    setPendingItems,
    setCustomerLocation,
    getActiveCount,
    clearAll,
};

export default conversationManager;
