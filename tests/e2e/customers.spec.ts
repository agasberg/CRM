import { expect, test, type Page } from "@playwright/test";

async function login(page: Page) {
  await page.goto("/kunder");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("Admin12345");
  await page.getByRole("button", { name: "Log ind" }).click();
  await expect(page.getByRole("heading", { name: "Kundeoversigt" })).toBeVisible();
}

test("login is required", async ({ page }) => {
  await page.goto("/kunder/ny");
  await expect(page).toHaveURL(/\/login\?next=%2Fkunder%2Fny/);
});

test("wrong password shows a Danish error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("forkert-kode");
  await page.getByRole("button", { name: "Log ind" }).click();
  await expect(page.getByText("Forkert e-mail eller adgangskode.")).toBeVisible();
});

test("create, edit and delete a customer", async ({ page }, info) => {
  await login(page);
  const name = `E2E Kunde ${info.project.name} ${Date.now()}`;

  await page.getByRole("link", { name: "Ny kunde" }).click();
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kundenavn skal udfyldes")).toBeVisible();

  await page.getByLabel("Kundenavn").fill(name);
  await page.locator("#annual_potential_amount").fill("1.250.000");
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  await expect(page.getByText("1.250.000 kr.")).toBeVisible();

  // Quick edit of "Vigtig info og aftaler" directly on the card
  await page.getByRole("region", { name: "Vigtig info og aftaler" }).getByRole("button", { name: "Rediger" }).click();
  await page.getByRole("region", { name: "Vigtig info og aftaler" }).getByRole("textbox").fill("Aftale om fragtfri levering");
  await page.getByRole("button", { name: "Gem", exact: true }).click();
  await expect(page.getByText("Aftale om fragtfri levering")).toBeVisible();

  // Search finds it
  await page.goto(`/kunder?q=${encodeURIComponent(name)}`);
  await expect(page.getByText("1 kunde")).toBeVisible();

  // Delete
  await page.getByRole("link", { name }).first().click();
  await page.locator("main").getByRole("button", { name: "Slet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
  await expect(page.getByText("Kunden er slettet.")).toBeVisible();
});

test("overdue and never-visited customers can be filtered", async ({ page }) => {
  await login(page);
  await page.goto("/kunder?besoeg=forfalden&sort=besoeg");
  await expect(page.getByText("Aldrig besøgt", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Forfalden", { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("sales columns can be turned on and off in the customer list", async ({ page }, info) => {
  test.skip(info.project.name === "mobil", "The column menu is tested on desktop");
  await login(page);
  const table = page.getByRole("table", { name: "Kunder" });
  // Default: 12 months is shown
  await expect(table.getByRole("columnheader", { name: /Salg 12 mdr/ })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: /Salg 36 mdr/ })).toHaveCount(0);

  await page.getByText("Kolonner", { exact: false }).first().click();
  await page.getByLabel("Vores salg, seneste 36 måneder").check();
  await expect(table.getByRole("columnheader", { name: /Salg 36 mdr/ })).toBeVisible();
  await page.getByLabel("Vores salg, seneste 12 måneder").uncheck();
  await expect(table.getByRole("columnheader", { name: /Salg 12 mdr/ })).toHaveCount(0);

  // The choice is remembered after a reload, and the column can be sorted
  await page.reload();
  await expect(table.getByRole("columnheader", { name: /Salg 36 mdr/ })).toBeVisible();
  await table.getByRole("link", { name: /Salg 36 mdr/ }).click();
  await expect(page).toHaveURL(/sort=salg36/);

  // Reset to the default for the other tests
  await page.getByText("Kolonner", { exact: false }).first().click();
  await page.getByLabel("Vores salg, seneste 36 måneder").uncheck();
  await page.getByLabel("Vores salg, seneste 12 måneder").check();
  await expect(table.getByRole("columnheader", { name: /Salg 12 mdr/ })).toBeVisible();
});
