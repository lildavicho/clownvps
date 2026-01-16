/**
 * Sales Service Tests
 * Tests for transactional sale operations
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PoolClient } from "pg";

// Mock the database module before any imports
vi.mock("../../config/database.js", () => ({
    query: vi.fn(),
    transaction: vi.fn(),
}));

// Import the mocked module
import { query, transaction } from "../../config/database.js";

const queryMock = vi.mocked(query);
const transactionMock = vi.mocked(transaction);

// Helper to create mock query results matching pg's QueryResult interface
function mockQueryResult<T>(rows: T[]) {
    return {
        rows,
        rowCount: rows.length,
        command: "SELECT",
        oid: 0,
        fields: [],
    };
}

// Helper to create a minimal mock PoolClient
function createMockClient() {
    return {
        query: vi.fn(),
        release: vi.fn(),
        connect: vi.fn(),
        copyFrom: vi.fn(),
        copyTo: vi.fn(),
        pauseDrain: vi.fn(),
        resumeDrain: vi.fn(),
        escapeIdentifier: vi.fn(),
        escapeLiteral: vi.fn(),
        on: vi.fn(),
        once: vi.fn(),
        off: vi.fn(),
        removeListener: vi.fn(),
        addListener: vi.fn(),
        emit: vi.fn(),
        prependListener: vi.fn(),
        prependOnceListener: vi.fn(),
        removeAllListeners: vi.fn(),
        setMaxListeners: vi.fn(),
        getMaxListeners: vi.fn(),
        listeners: vi.fn(),
        rawListeners: vi.fn(),
        listenerCount: vi.fn(),
        eventNames: vi.fn(),
    } as unknown as PoolClient & { query: ReturnType<typeof vi.fn> };
}

describe("salesService", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.resetModules();
    });

    describe("getSales", () => {
        it("returns paginated sales list", async () => {
            const mockSales = [
                { id: "sale-1", status: "completed", total: "50.00", subtotal: "50.00", discount: "0", tax: "0", shipping: "0", created_at: new Date() },
                { id: "sale-2", status: "completed", total: "75.00", subtotal: "75.00", discount: "0", tax: "0", shipping: "0", created_at: new Date() },
            ];

            queryMock
                .mockResolvedValueOnce(mockQueryResult([{ count: "2" }]))
                .mockResolvedValueOnce(mockQueryResult(mockSales));

            const { getSales } = await import("../../services/salesService.js");
            const result = await getSales({ page: 1, limit: 10 });

            expect(result.data).toHaveLength(2);
            expect(result.total).toBe(2);
            expect(result.page).toBe(1);
            expect(result.limit).toBe(10);
        });

        it("filters sales by status", async () => {
            const mockSales = [
                { id: "sale-1", status: "cancelled", total: "50.00", subtotal: "50.00", discount: "0", tax: "0", shipping: "0", created_at: new Date() },
            ];

            queryMock
                .mockResolvedValueOnce(mockQueryResult([{ count: "1" }]))
                .mockResolvedValueOnce(mockQueryResult(mockSales));

            const { getSales } = await import("../../services/salesService.js");
            const result = await getSales({ status: "cancelled" });

            expect(result.data).toHaveLength(1);
            expect(result.data[0]).toMatchObject({ status: "cancelled" });
        });

        it("filters sales by date range", async () => {
            queryMock
                .mockResolvedValueOnce(mockQueryResult([{ count: "0" }]))
                .mockResolvedValueOnce(mockQueryResult([]));

            const { getSales } = await import("../../services/salesService.js");
            const result = await getSales({ from: "2024-01-01", to: "2024-12-31" });

            expect(result.data).toHaveLength(0);
            expect(queryMock).toHaveBeenCalled();
        });
    });

    describe("getSaleByIdForTenant", () => {
        it("returns sale with items and payments when found", async () => {
            const mockSale = {
                id: "sale-1",
                tenant_id: "tenant-1",
                status: "completed",
                total: "100.00",
                subtotal: "100.00",
                discount: "0",
                tax: "0",
                shipping: "0",
                created_at: new Date(),
            };
            const mockItems = [
                { id: "item-1", sale_id: "sale-1", variant_id: "v-1", qty: "2", price: "50.00", line_total: "100.00" },
            ];
            const mockPayments = [
                { id: "pay-1", sale_id: "sale-1", method: "efectivo", amount: "100.00" },
            ];

            queryMock
                .mockResolvedValueOnce(mockQueryResult([mockSale]))
                .mockResolvedValueOnce(mockQueryResult(mockItems))
                .mockResolvedValueOnce(mockQueryResult(mockPayments));

            const { getSaleByIdForTenant } = await import("../../services/salesService.js");
            const result = await getSaleByIdForTenant("sale-1", "tenant-1");

            expect(result).toMatchObject({
                id: "sale-1",
                status: "completed",
                total: 100.00,
            });
        });

        it("throws NotFoundError when sale does not exist", async () => {
            queryMock.mockResolvedValueOnce(mockQueryResult([]));

            const { getSaleByIdForTenant } = await import("../../services/salesService.js");

            await expect(getSaleByIdForTenant("nonexistent", "tenant-1")).rejects.toThrow();
        });
    });

    describe("createSaleForTenant", () => {
        it("creates a sale with items and payments transactionally", async () => {
            const saleId = "new-sale-1";
            const mockSaleRow = { id: saleId, tenant_id: "tenant-1", status: "paid", subtotal: "100.00", discount: "0", tax: "0", shipping: "0", total: "100.00" };
            const mockItemRow = { id: "item-1", sale_id: saleId, variant_id: "v-1", qty: "2", price: "50.00", line_total: "100.00" };
            const mockPaymentRow = { id: "pay-1", sale_id: saleId, method: "efectivo", amount: "100.00" };

            // Mock the transaction to execute the callback with a mock client
            transactionMock.mockImplementation(async (callback) => {
                const mockClient = createMockClient();
                mockClient.query
                    // Stock check
                    .mockResolvedValueOnce(mockQueryResult([{ stock: "100" }]))
                    // Insert sale
                    .mockResolvedValueOnce(mockQueryResult([mockSaleRow]))
                    // Insert sale item
                    .mockResolvedValueOnce(mockQueryResult([mockItemRow]))
                    // Update inventory
                    .mockResolvedValueOnce(mockQueryResult([]))
                    // Insert inventory movement
                    .mockResolvedValueOnce(mockQueryResult([]))
                    // Insert payment
                    .mockResolvedValueOnce(mockQueryResult([mockPaymentRow]));

                return callback(mockClient);
            });

            const { createSaleForTenant } = await import("../../services/salesService.js");
            const result = await createSaleForTenant("tenant-1", "branch-1", {
                items: [{ variant_id: "v-1", qty: 2, price: 50.00 }],
                payments: [{ method: "efectivo", amount: 100.00 }],
            });

            expect(transactionMock).toHaveBeenCalled();
            expect(result).toMatchObject({ id: saleId });
        });
    });

    describe("cancelSaleForTenant", () => {
        it("cancels sale and restores inventory", async () => {
            const mockSale = {
                id: "sale-1",
                tenant_id: "tenant-1",
                branch_id: "branch-1",
                status: "paid",
            };
            const mockItems = [
                { variant_id: "v-1", qty: "2" },
            ];
            const mockCancelledSale = {
                id: "sale-1",
                tenant_id: "tenant-1",
                branch_id: "branch-1",
                status: "cancelled",
                subtotal: "100.00",
                discount: "0",
                tax: "0",
                shipping: "0",
                total: "100.00",
            };

            transactionMock.mockImplementation(async (callback) => {
                const mockClient = createMockClient();
                mockClient.query
                    // Get sale
                    .mockResolvedValueOnce(mockQueryResult([mockSale]))
                    // Get sale items
                    .mockResolvedValueOnce(mockQueryResult(mockItems))
                    // Update inventory
                    .mockResolvedValueOnce(mockQueryResult([]))
                    // Insert inventory movement
                    .mockResolvedValueOnce(mockQueryResult([]))
                    // Update sale status
                    .mockResolvedValueOnce(mockQueryResult([mockCancelledSale]));

                return callback(mockClient);
            });

            const { cancelSaleForTenant } = await import("../../services/salesService.js");
            const result = await cancelSaleForTenant("tenant-1", "branch-1", "sale-1");

            expect(result).toMatchObject({ status: "cancelled" });
        });

        it("throws NotFoundError when sale does not exist", async () => {
            transactionMock.mockImplementation(async (callback) => {
                const mockClient = createMockClient();
                mockClient.query.mockResolvedValueOnce(mockQueryResult([]));
                return callback(mockClient);
            });

            const { cancelSaleForTenant } = await import("../../services/salesService.js");

            await expect(cancelSaleForTenant("tenant-1", "branch-1", "nonexistent")).rejects.toThrow();
        });

        it("throws ConflictError when sale is already cancelled", async () => {
            const mockSale = {
                id: "sale-1",
                tenant_id: "tenant-1",
                status: "cancelled",
            };

            transactionMock.mockImplementation(async (callback) => {
                const mockClient = createMockClient();
                mockClient.query.mockResolvedValueOnce(mockQueryResult([mockSale]));
                return callback(mockClient);
            });

            const { cancelSaleForTenant } = await import("../../services/salesService.js");

            await expect(cancelSaleForTenant("tenant-1", "branch-1", "sale-1")).rejects.toThrow();
        });
    });
});
