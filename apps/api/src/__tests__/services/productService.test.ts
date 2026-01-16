/**
 * Product Service Tests
 * Tests for product and variant operations
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.hoisted(() => vi.fn());
const poolMock = vi.hoisted(() => ({
    connect: vi.fn(),
}));

vi.mock("../../config/database.js", () => ({
    query: queryMock,
    pool: poolMock,
}));

type QueryResult<Row> = { rows: Row[]; rowCount?: number };

describe("productService", () => {
    beforeEach(() => {
        queryMock.mockReset();
        poolMock.connect.mockReset();
    });

    describe("getProducts", () => {
        it("returns products with variants", async () => {
            const mockProducts = [
                {
                    id: "p-1",
                    name: "Producto A",
                    brand: "Marca A",
                    active: true,
                    variants: [],
                },
                {
                    id: "p-2",
                    name: "Producto B",
                    brand: "Marca B",
                    active: true,
                    variants: [],
                },
            ];
            const mockVariants = [
                { product_id: "p-1", id: "v-1", sku: "SKU-001", price: 25.00 },
                { product_id: "p-2", id: "v-2", sku: "SKU-002", price: 15.00 },
            ];

            queryMock.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("FROM products")) {
                    return { rows: mockProducts };
                }
                if (sql.includes("FROM product_variants")) {
                    return { rows: mockVariants };
                }
                return { rows: [] };
            });

            const { getProducts } = await import("../../services/productService.js");
            const result = await getProducts();

            expect(result).toHaveLength(2);
            expect(result[0]).toMatchObject({ id: "p-1", name: "Producto A" });
        });

        it("filters by active status", async () => {
            queryMock.mockResolvedValue({ rows: [] });

            const { getProducts } = await import("../../services/productService.js");
            await getProducts({ active: false });

            expect(queryMock).toHaveBeenCalledWith(
                expect.stringContaining("active ="),
                expect.any(Array)
            );
        });

        it("applies limit and offset for pagination", async () => {
            queryMock.mockResolvedValue({ rows: [] });

            const { getProducts } = await import("../../services/productService.js");
            await getProducts({ limit: 10, offset: 20 });

            expect(queryMock).toHaveBeenCalledWith(
                expect.stringContaining("LIMIT"),
                expect.any(Array)
            );
        });
    });

    describe("getProductById", () => {
        it("returns product with variants when found", async () => {
            const mockProduct = {
                id: "p-1",
                name: "Producto A",
                brand: "Marca A",
                model: "Model X",
                active: true,
            };
            const mockVariants = [
                { id: "v-1", product_id: "p-1", sku: "SKU-001", price: 25.00 },
            ];

            queryMock.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("FROM products") && sql.includes("WHERE")) {
                    return { rows: [mockProduct] };
                }
                if (sql.includes("FROM product_variants")) {
                    return { rows: mockVariants };
                }
                return { rows: [] };
            });

            const { getProductById } = await import("../../services/productService.js");
            const result = await getProductById("p-1");

            expect(result).toMatchObject({
                id: "p-1",
                name: "Producto A",
                brand: "Marca A",
            });
        });

        it("throws NotFoundError when product does not exist", async () => {
            queryMock.mockResolvedValue({ rows: [] });

            const { getProductById } = await import("../../services/productService.js");

            await expect(getProductById("nonexistent")).rejects.toThrow();
        });
    });

    describe("searchProducts", () => {
        it("searches products by name", async () => {
            const mockProducts = [
                { id: "p-1", name: "Vape Cherry", brand: "Brand A" },
            ];

            queryMock.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("FROM products") && sql.includes("ILIKE")) {
                    return { rows: mockProducts };
                }
                if (sql.includes("FROM product_variants")) {
                    return { rows: [] };
                }
                return { rows: [] };
            });

            const { searchProducts } = await import("../../services/productService.js");
            const result = await searchProducts("Cherry");

            expect(result).toHaveLength(1);
            expect(result[0].name).toContain("Cherry");
        });

        it("searches products by brand", async () => {
            const mockProducts = [
                { id: "p-1", name: "Product A", brand: "Premium Brand" },
            ];

            queryMock.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("ILIKE")) {
                    return { rows: mockProducts };
                }
                return { rows: [] };
            });

            const { searchProducts } = await import("../../services/productService.js");
            const result = await searchProducts("Premium");

            expect(result).toHaveLength(1);
        });

        it("searches products by flavor", async () => {
            queryMock.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("ILIKE") && sql.includes("flavor")) {
                    return { rows: [{ id: "p-1", name: "Vape", flavor: "Mango" }] };
                }
                return { rows: [] };
            });

            const { searchProducts } = await import("../../services/productService.js");
            const result = await searchProducts("Mango");

            expect(queryMock).toHaveBeenCalledWith(
                expect.stringContaining("ILIKE"),
                expect.any(Array)
            );
        });

        it("returns empty array when no matches", async () => {
            queryMock.mockResolvedValue({ rows: [] });

            const { searchProducts } = await import("../../services/productService.js");
            const result = await searchProducts("NonexistentProduct");

            expect(result).toHaveLength(0);
        });
    });

    describe("createProductForTenant", () => {
        it("creates a product with variant and initial stock", async () => {
            const mockClient = {
                query: vi.fn(),
                release: vi.fn(),
            };

            const mockProduct = {
                id: "new-product-1",
                tenant_id: "tenant-1",
                name: "Nuevo Producto",
                brand: "Nueva Marca",
                active: true,
            };
            const mockVariant = {
                id: "new-variant-1",
                product_id: "new-product-1",
                sku: "SKU-NEW-001",
                price: 50.00,
            };

            mockClient.query.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql.includes("INSERT INTO products")) {
                    return { rows: [mockProduct] };
                }
                if (sql.includes("INSERT INTO product_variants")) {
                    return { rows: [mockVariant] };
                }
                if (sql.includes("INSERT INTO inventory")) {
                    return { rows: [{}], rowCount: 1 };
                }
                if (sql === "BEGIN" || sql === "COMMIT") {
                    return { rows: [] };
                }
                return { rows: [] };
            });

            poolMock.connect.mockResolvedValue(mockClient);

            const { createProductForTenant } = await import("../../services/productService.js");
            const result = await createProductForTenant("tenant-1", "branch-1", {
                name: "Nuevo Producto",
                variant: {
                    attributes: { brand: "Nueva Marca" },
                    price: 50.00,
                    cost: 30.00,
                },
                stock: 100,
            });

            expect(poolMock.connect).toHaveBeenCalled();
            expect(mockClient.query).toHaveBeenCalledWith("BEGIN");
            expect(result).toMatchObject({
                id: "new-product-1",
                name: "Nuevo Producto",
            });
        });

        it("rolls back transaction on error", async () => {
            const mockClient = {
                query: vi.fn(),
                release: vi.fn(),
            };

            mockClient.query.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
                if (sql === "BEGIN") {
                    return { rows: [] };
                }
                if (sql.includes("INSERT INTO products")) {
                    throw new Error("Database error");
                }
                if (sql === "ROLLBACK") {
                    return { rows: [] };
                }
                return { rows: [] };
            });

            poolMock.connect.mockResolvedValue(mockClient);

            const { createProductForTenant } = await import("../../services/productService.js");

            await expect(
                createProductForTenant("tenant-1", "branch-1", {
                    name: "Failed Product",
                    variant: {
                        attributes: { brand: "Brand" },
                        price: 10.00,
                        cost: 5.00,
                    },
                    stock: 10,
                })
            ).rejects.toThrow("Database error");

            expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
            expect(mockClient.release).toHaveBeenCalled();
        });
    });
});
