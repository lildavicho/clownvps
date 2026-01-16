/**
 * Inventory Service Tests
 * Tests for stock management operations
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.hoisted(() => vi.fn());

vi.mock("../../config/database.js", () => ({
    query: queryMock,
}));

type QueryResult<Row> = { rows: Row[]; rowCount?: number };

describe("inventoryService", () => {
    beforeEach(() => {
        queryMock.mockReset();
    });

    describe("getInventory", () => {
        it("returns inventory items with product details", async () => {
            const mockInventory = [
                {
                    tenant_id: "tenant-1",
                    branch_id: "branch-1",
                    variant_id: "v-1",
                    stock: 50,
                    product_name: "Producto A",
                    variant_sku: "SKU-001",
                    price: 25.00,
                },
                {
                    tenant_id: "tenant-1",
                    branch_id: "branch-1",
                    variant_id: "v-2",
                    stock: 10,
                    product_name: "Producto B",
                    variant_sku: "SKU-002",
                    price: 15.00,
                },
            ];

            queryMock.mockResolvedValue({ rows: mockInventory });

            const { getInventory } = await import("../../services/inventoryService.js");
            const result = await getInventory({ branchId: "branch-1" });

            expect(result).toHaveLength(2);
            expect(result[0]).toMatchObject({
                variant_id: "v-1",
                stock: 50,
                product_name: "Producto A",
            });
        });

        it("filters low stock items when lowStock option is true", async () => {
            const mockLowStock = [
                {
                    tenant_id: "tenant-1",
                    branch_id: "branch-1",
                    variant_id: "v-2",
                    stock: 5,
                    product_name: "Producto B",
                    variant_sku: "SKU-002",
                    price: 15.00,
                },
            ];

            queryMock.mockResolvedValue({ rows: mockLowStock });

            const { getInventory } = await import("../../services/inventoryService.js");
            const result = await getInventory({ lowStock: true });

            expect(result).toHaveLength(1);
            expect(result[0].stock).toBeLessThanOrEqual(10);
        });
    });

    describe("getStock", () => {
        it("returns stock quantity for a variant", async () => {
            queryMock.mockResolvedValue({ rows: [{ stock: 25 }] });

            const { getStock } = await import("../../services/inventoryService.js");
            const result = await getStock("variant-1", "branch-1");

            expect(result).toBe(25);
        });

        it("returns 0 when variant has no inventory record", async () => {
            queryMock.mockResolvedValue({ rows: [] });

            const { getStock } = await import("../../services/inventoryService.js");
            const result = await getStock("nonexistent", "branch-1");

            expect(result).toBe(0);
        });
    });

    describe("updateStock", () => {
        it("creates or updates stock with UPSERT", async () => {
            const mockResult = {
                tenant_id: "tenant-1",
                branch_id: "branch-1",
                variant_id: "v-1",
                stock: 100,
                updated_at: new Date(),
            };

            queryMock.mockResolvedValue({ rows: [mockResult] });

            const { updateStock } = await import("../../services/inventoryService.js");
            const result = await updateStock("v-1", 100, "branch-1");

            expect(result).toMatchObject({
                variant_id: "v-1",
                stock: 100,
            });
            expect(queryMock).toHaveBeenCalledWith(
                expect.stringContaining("ON CONFLICT"),
                expect.any(Array)
            );
        });
    });

    describe("adjustStock", () => {
        it("adds stock when adjustment is positive", async () => {
            const mockResult = {
                tenant_id: "tenant-1",
                branch_id: "branch-1",
                variant_id: "v-1",
                stock: 60,
                updated_at: new Date(),
            };

            queryMock.mockResolvedValue({ rows: [mockResult] });

            const { adjustStock } = await import("../../services/inventoryService.js");
            const result = await adjustStock("v-1", 10, "branch-1");

            expect(result.stock).toBe(60);
        });

        it("subtracts stock when adjustment is negative", async () => {
            const mockResult = {
                tenant_id: "tenant-1",
                branch_id: "branch-1",
                variant_id: "v-1",
                stock: 40,
                updated_at: new Date(),
            };

            queryMock.mockResolvedValue({ rows: [mockResult] });

            const { adjustStock } = await import("../../services/inventoryService.js");
            const result = await adjustStock("v-1", -10, "branch-1");

            expect(result.stock).toBe(40);
        });

        it("never allows stock to go below zero", async () => {
            const mockResult = {
                tenant_id: "tenant-1",
                branch_id: "branch-1",
                variant_id: "v-1",
                stock: 0,
                updated_at: new Date(),
            };

            queryMock.mockResolvedValue({ rows: [mockResult] });

            const { adjustStock } = await import("../../services/inventoryService.js");
            const result = await adjustStock("v-1", -1000, "branch-1");

            expect(result.stock).toBeGreaterThanOrEqual(0);
        });
    });

    describe("checkAvailability", () => {
        it("returns available:true when all items have sufficient stock", async () => {
            queryMock.mockResolvedValue({ rows: [{ stock: 100 }] });

            const { checkAvailability } = await import("../../services/inventoryService.js");
            const result = await checkAvailability([
                { variantId: "v-1", qty: 5 },
                { variantId: "v-2", qty: 10 },
            ]);

            expect(result.available).toBe(true);
            expect(result.unavailable).toHaveLength(0);
        });

        it("returns available:false with details when stock is insufficient", async () => {
            queryMock.mockImplementation(async (_sql: string, params: string[]): Promise<QueryResult<{ stock: number }>> => {
                if (params[2] === "v-1") {
                    return { rows: [{ stock: 2 }] };
                }
                return { rows: [{ stock: 100 }] };
            });

            const { checkAvailability } = await import("../../services/inventoryService.js");
            const result = await checkAvailability([
                { variantId: "v-1", qty: 5 },
                { variantId: "v-2", qty: 10 },
            ]);

            expect(result.available).toBe(false);
            expect(result.unavailable).toHaveLength(1);
            expect(result.unavailable[0]).toMatchObject({
                variantId: "v-1",
                requested: 5,
                available: 2,
            });
        });

        it("treats missing inventory records as zero stock", async () => {
            queryMock.mockResolvedValue({ rows: [] });

            const { checkAvailability } = await import("../../services/inventoryService.js");
            const result = await checkAvailability([{ variantId: "nonexistent", qty: 1 }]);

            expect(result.available).toBe(false);
            expect(result.unavailable[0].available).toBe(0);
        });
    });

    describe("decreaseStock", () => {
        it("decreases stock for multiple items", async () => {
            queryMock.mockResolvedValue({ rows: [], rowCount: 1 });

            const { decreaseStock } = await import("../../services/inventoryService.js");
            await decreaseStock([
                { variantId: "v-1", qty: 2 },
                { variantId: "v-2", qty: 3 },
            ]);

            expect(queryMock).toHaveBeenCalledTimes(2);
        });
    });

    describe("increaseStock", () => {
        it("increases stock for multiple items", async () => {
            queryMock.mockResolvedValue({ rows: [], rowCount: 1 });

            const { increaseStock } = await import("../../services/inventoryService.js");
            await increaseStock([
                { variantId: "v-1", qty: 5 },
                { variantId: "v-2", qty: 10 },
            ]);

            expect(queryMock).toHaveBeenCalledTimes(2);
        });
    });

    describe("getLowStock", () => {
        it("returns items with stock at or below threshold", async () => {
            const mockLowStock = [
                { variant_id: "v-1", stock: 3, product_name: "Producto A" },
                { variant_id: "v-2", stock: 8, product_name: "Producto B" },
            ];

            queryMock.mockResolvedValue({ rows: mockLowStock });

            const { getLowStock } = await import("../../services/inventoryService.js");
            const result = await getLowStock(10);

            expect(result).toHaveLength(2);
            result.forEach((item) => {
                expect(item.stock).toBeLessThanOrEqual(10);
            });
        });

        it("uses default threshold of 10 when not specified", async () => {
            queryMock.mockResolvedValue({ rows: [] });

            const { getLowStock } = await import("../../services/inventoryService.js");
            await getLowStock();

            expect(queryMock).toHaveBeenCalledWith(
                expect.any(String),
                expect.arrayContaining([10])
            );
        });
    });
});
