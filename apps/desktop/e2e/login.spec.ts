import { expect, test } from "@playwright/test";

function base64UrlEncode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function makeJwt(payload: Record<string, unknown>): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "none", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(payload));
  return `${header}.${body}.sig`;
}

test("login redirects to dashboard", async ({ page }) => {
  await page.route("**/api/auth/login", async (route) => {
    const exp = Math.floor(Date.now() / 1000) + 60 * 60;
    const token = makeJwt({ exp, tenant_id: "tenant-1", user_id: "user-1", role: "super_admin" });

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        token,
        user: {
          id: "user-1",
          email: "admin@example.com",
          full_name: "Admin",
          tenant_id: "tenant-1",
          role: "super_admin",
          branch_id: null,
          permissions: ["*"],
        },
      }),
    });
  });

  await page.goto("/#/login");
  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Contrasena").fill("password1");
  await page.getByRole("button", { name: "Iniciar sesion" }).click();

  await page.waitForURL("**/#/dashboard");
  await expect(page.getByRole("heading", { name: "Vista General" })).toBeVisible();
});

