import { expect, test } from "@playwright/test";

test("POS route redirects to login when unauthenticated", async ({ page }) => {
  await page.goto("/#/pos");
  await page.waitForURL("**/#/login");
  await expect(page.getByRole("button", { name: "Iniciar sesion" })).toBeVisible();
});

