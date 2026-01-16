import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

const poolMock = vi.hoisted(() => ({
  query: vi.fn(),
  connect: vi.fn(),
}));

const bcryptCompareMock = vi.hoisted(() => vi.fn());

vi.mock("../../config/database.js", () => ({
  pool: poolMock,
}));

vi.mock("bcryptjs", () => ({
  default: {
    compare: bcryptCompareMock,
  },
}));

type QueryResult<Row> = { rows: Row[]; rowCount?: number };

function buildApp(router: express.Router): express.Express {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", router);
  return app;
}

describe("routes/auth", () => {
  beforeEach(() => {
    poolMock.query.mockReset();
    bcryptCompareMock.mockReset();
  });

  it("returns 401 when user is not found", async () => {
    poolMock.query.mockImplementation(async (sql: string): Promise<QueryResult<unknown>> => {
      if (sql.includes("from public.app_users")) {
        return { rows: [] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    });

    const { default: authRouter } = await import("../../routes/auth.js");
    const app = buildApp(authRouter);

    const res = await request(app).post("/api/auth/login").send({ email: "missing@example.com", password: "password1" });
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false });
  });

  it("returns 401 when password is invalid", async () => {
    bcryptCompareMock.mockResolvedValue(false);

    poolMock.query.mockImplementation(async (sql: string): Promise<QueryResult<Record<string, unknown>>> => {
      if (sql.includes("from public.app_users")) {
        return {
          rows: [
            {
              id: "user-1",
              email: "user@example.com",
              password_hash: "hash",
              full_name: "User",
              is_active: true,
            },
          ],
        };
      }
      throw new Error(`Unexpected query: ${sql}`);
    });

    const { default: authRouter } = await import("../../routes/auth.js");
    const app = buildApp(authRouter);

    const res = await request(app).post("/api/auth/login").send({ email: "user@example.com", password: "badpass" });
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false });
  });

  it("returns 400 when user has multiple tenants and tenant_id is missing", async () => {
    bcryptCompareMock.mockResolvedValue(true);

    poolMock.query.mockImplementation(async (sql: string): Promise<QueryResult<Record<string, unknown>>> => {
      if (sql.includes("from public.app_users")) {
        return {
          rows: [
            {
              id: "user-1",
              email: "user@example.com",
              password_hash: "hash",
              full_name: "User",
              is_active: true,
            },
          ],
        };
      }
      if (sql.includes("from public.user_roles")) {
        return {
          rows: [
            { tenant_id: "tenant-1", role_name: "tenant_admin", branch_id: null },
            { tenant_id: "tenant-2", role_name: "cashier", branch_id: null },
          ],
        };
      }
      throw new Error(`Unexpected query: ${sql}`);
    });

    const { default: authRouter } = await import("../../routes/auth.js");
    const app = buildApp(authRouter);

    const res = await request(app).post("/api/auth/login").send({ email: "user@example.com", password: "password1" });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
    });
    expect(Array.isArray(res.body.tenants)).toBe(true);
    expect(res.body.tenants).toHaveLength(2);
  });

  it("returns token and user data for successful login", async () => {
    bcryptCompareMock.mockResolvedValue(true);

    poolMock.query.mockImplementation(async (sql: string): Promise<QueryResult<Record<string, unknown>>> => {
      if (sql.includes("from public.app_users")) {
        return {
          rows: [
            {
              id: "user-1",
              email: "admin@example.com",
              password_hash: "hash",
              full_name: "Admin",
              is_active: true,
            },
          ],
        };
      }
      if (sql.includes("from public.user_roles")) {
        return {
          rows: [{ tenant_id: "tenant-1", role_name: "super_admin", branch_id: "branch-1" }],
        };
      }
      if (sql.includes("from public.tenants")) {
        return {
          rows: [{ id: "tenant-1", status: "active", is_active: true, subscription_ends_at: null, trial_ends_at: null }],
        };
      }
      throw new Error(`Unexpected query: ${sql}`);
    });

    const { default: authRouter } = await import("../../routes/auth.js");
    const app = buildApp(authRouter);

    const res = await request(app).post("/api/auth/login").send({ email: "admin@example.com", password: "password1" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      user: {
        email: "admin@example.com",
        tenant_id: "tenant-1",
        role: "super_admin",
      },
    });
    expect(typeof res.body.token).toBe("string");

    const decoded = jwt.decode(res.body.token) as Record<string, unknown> | null;
    expect(decoded?.tenant_id).toBe("tenant-1");
    expect(decoded?.role).toBe("super_admin");
  });
});

