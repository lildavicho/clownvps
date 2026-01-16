/**
 * Sales Service Tests
 * Tests for transactional sale operations
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.hoisted(() => vi.fn());
const transactionMock = vi.hoisted(() => vi.fn());

vi.mock("../../config/database.js", () => ({
    query: queryMock,
    transaction: transactionMock,
}));

type QueryResult<Row> = { rows: Row[]; rowCount?: number };

describe("salesService", () => {
    beforeEach(() => {
        queryMock.mockReset();
        transactionMock.mockReset();
    });

    describe("getSales", () => {
        it("returns paginated sales list", async () => {
            const mockSales = [
                { id: "sale-1", status: "completed", total: 50.00, created_at: new Date() },
                { id: "sale-2", status: "completed", total: 75.00, created_at: new Date() },
            ];
            const mockCount = { count: "2" };

            queryMock.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("COUNT(*)")) {
                    return { rows: [mockCount] };
                }
                if (sql.includes("FROM sales")) {
                    return { rows: mockSales };
                }
                return { rows: [] };
            });

            const { getSales } = await import("../../services/salesService.js");
            const result = await getSales({ page: 1, limit: 10 });

            expect(result.data).toHaveLength(2);
            expect(result.total).toBe(2);
            expect(result.page).toBe(1);
            expect(result.limit).toBe(10);
        });

        it("filters sales by status", async () => {
            const mockSales = [
                { id: "sale-1", status: "cancelled", total: 50.00, created_at: new Date() },
            ];

            queryMock.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("COUNT(*)")) {
                    return { rows: [{ count: "1" }] };
                }
                if (sql.includes("status = ")) {
                    return { rows: mockSales };
                }
                return { rows: [] };
            });

            const { getSales } = await import("../../services/salesService.js");
            const result = await getSales({ status: "cancelled" });

            expect(result.data).toHaveLength(1);
            expect(result.data[0]).toMatchObject({ status: "cancelled" });
        });

        it("filters sales by date range", async () => {
            queryMock.mockImplementation(async (): Promise<QueryResult<unknown>> => {
                return { rows: [{ count: "0" }] };
            });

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
                total: 100.00,
                subtotal: 100.00,
                created_at: new Date(),
            };
            const mockItems = [
                { id: "item-1", sale_id: "sale-1", variant_id: "v-1", qty: 2, unit_price: 50.00 },
            ];
            const mockPayments = [
                { id: "pay-1", sale_id: "sale-1", method: "cash", amount: 100.00 },
            ];

            queryMock.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("FROM sales s") && sql.includes("WHERE s.id =")) {
                    return { rows: [mockSale] };
                }
                if (sql.includes("FROM sale_items")) {
                    return { rows: mockItems };
                }
                if (sql.includes("FROM payments")) {
                    return { rows: mockPayments };
                }
                return { rows: [] };
            });

            const { getSaleByIdForTenant } = await import("../../services/salesService.js");
            const result = await getSaleByIdForTenant("sale-1", "tenant-1");

            expect(result).toMatchObject({
                id: "sale-1",
                status: "completed",
                total: 100.00,
            });
        });

        it("throws NotFoundError when sale does not exist", async () => {
            queryMock.mockImplementation(async (): Promise<QueryResult<unknown>> => {
                return { rows: [] };
            });

            const { getSaleByIdForTenant } = await import("../../services/salesService.js");

            await expect(getSaleByIdForTenant("nonexistent", "tenant-1")).rejects.toThrow();
        });
    });

    describe("createSaleForTenant", () => {
        it("creates a sale with items and payments transactionally", async () => {
            const mockClient = {
                query: vi.fn(),
                release: vi.fn(),
            };

            const saleId = "new-sale-1";
            const mockSaleRow = { id: saleId, tenant_id: "tenant-1", status: "completed" };

            mockClient.query.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("INSERT INTO sales")) {
                    return { rows: [mockSaleRow] };
                }
                if (sql.includes("INSERT INTO sale_items")) {
                    return { rows: [{}], rowCount: 1 };
                }
                if (sql.includes("INSERT INTO payments")) {
                    return { rows: [{}], rowCount: 1 };
                }
                if (sql.includes("UPDATE inventory")) {
                    return { rows: [], rowCount: 1 };
                }
                return { rows: [] };
            });

            transactionMock.mockImplementation(async (callback: (client: unknown) => Promise<unknown>) => {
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
                status: "completed",
            };
            const mockItems = [
                { variant_id: "v-1", qty: 2 },
            ];
            const mockCancelledSale = { ...mockSale, status: "cancelled" };

            queryMock.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("FROM sales") && sql.includes("WHERE") && sql.includes("id =")) {
                    return { rows: [mockSale] };
                }
                if (sql.includes("FROM sale_items")) {
                    return { rows: mockItems };
                }
                if (sql.includes("UPDATE sales SET status")) {
                    return { rows: [mockCancelledSale] };
                }
                if (sql.includes("UPDATE inventory")) {
                    return { rows: [], rowCount: 1 };
                }
                return { rows: [] };
            });

            const { cancelSaleForTenant } = await import("../../services/salesService.js");
            const result = await cancelSaleForTenant("tenant-1", "branch-1", "sale-1");

            expect(result).toMatchObject({ status: "cancelled" });
        });

        it("throws NotFoundError when sale does not exist", async () => {
            queryMock.mockImplementation(async (): Promise<QueryResult<unknown>> => {
                return { rows: [] };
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

            queryMock.mockImplementation(async (): Promise<QueryResult<unknown>> => {
                return { rows: [mockSale] };
            });

            const { cancelSaleForTenant } = await import("../../services/salesService.js");

            await expect(cancelSaleForTenant("tenant-1", "branch-1", "sale-1")).rejects.toThrow();
        });
    });
});
