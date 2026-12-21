import { expect, test } from "@playwright/test";

test("public landing page links to account creation", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /good support starts with shared context/i }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByLabel("Organization", { exact: true })).toBeVisible();
});

test("registration form exposes its required fields", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByLabel("Work email")).toBeVisible();
  await expect(page.getByLabel("Organization", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
});
