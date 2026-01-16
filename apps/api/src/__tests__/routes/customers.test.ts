import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbClientMock = vi.hoisted(() => ({
  query: vi.fn(),
}));

vi.mock("../../middleware/tenantAuth.js", () => ({
  tenantAuth: (req: unknown, _res: unknown, next: (err?: unknown) => void) => {
    const r = req as Record<string, unknown>;
    r.tenant_id = "tenant-1";
    r.user_id = "user-1";
    r.role = "super_admin";
    r.db = dbClientMock;
    next();
  },
}));

vi.mock("../../middleware/authorize.js", () => ({
  authorize: () => (_req: unknown, _res: unknown, next: (err?: unknown) => void) => next(),
}));

vi.mock("../../utils/auditLogger.js", () => ({
  logAudit: vi.fn(),
}));

describe("routes/customers", () => {
  beforeEach(() => {
    dbClientMock.query.mockReset();
  });

  it("lists customers", async () => {
    dbClientMock.query.mockImplementation(async (sql: string) => {
      if (!sql.includes("from public.customers")) {
        throw new Error(`Unexpected query: ${sql}`);
      }
      return {
        rows: [
          {
            id: "customer-1",
            tenant_id: "tenant-1",
            name: "Juan Perez",
            phone: "0999999999",
            address_jsonb: { email: "juan@example.com", address: "Quito" },
          },
        ],
        rowCount: 1,
      };
    });

    const { default: customersRouter } = await import("../../routes/customers.js");
    const app = express();
    app.use(express.json());
    app.use("/api/customers", customersRouter);

    const res = await request(app).get("/api/customers");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      count: 1,
    });
    expect(res.body.data).toEqual([
      {
        id: "customer-1",
        tenant_id: "tenant-1",
        name: "Juan Perez",
        phone: "0999999999",
        email: "juan@example.com",
        address: "Quito",
      },
    ]);
  });
});
