import { expect, test } from "@playwright/test";

test("protected routes redirect to login when unauthenticated", async ({ page }) => {
  await page.goto("/#/inventory");
  await page.waitForURL("**/#/login");
  await expect(page.getByRole("button", { name: "Iniciar sesion" })).toBeVisible();
});

