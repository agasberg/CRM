/**
 * Fase 14: competitors. An admin adds a competitor under Indstillinger, a
 * customer gets it (plus own production) on the edit form, the card and the
 * list filter show it, "Ved ikke" clears the choice, and the unused
 * competitor can then be deleted again.
 */
import { expect, test, type Page } from "@playwright/test";

async function login(page: Page) {
  await page.goto("/kunder");
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("Admin12345");
  await page.getByRole("button", { name: "Log ind" }).click();
  await expect(page.getByRole("heading", { name: "Kundeoversigt" })).toBeVisible();
}

test("competitors on a customer, from Indstillinger to the list filter", async ({ page }, info) => {
  await login(page);
  const stamp = `${info.project.name} ${Date.now()}`;
  const rival = `E2E Rival ${stamp}`;
  const customer = `E2E Konkurrent ${stamp}`;

  // Indstillinger: add a competitor; the same name twice is refused
  await page.goto("/indstillinger");
  const settings = page.locator("main");
  await settings.getByLabel("Ny konkurrent").fill(rival);
  await settings.getByRole("button", { name: "Tilføj" }).click();
  await expect(settings.getByText(`${rival} er tilføjet.`)).toBeVisible();
  await settings.getByLabel("Ny konkurrent").fill(rival.toUpperCase());
  await settings.getByRole("button", { name: "Tilføj" }).click();
  await expect(settings.getByText("Der findes allerede en konkurrent med det navn.")).toBeVisible();

  // A new customer with the competitor as main supplier and own production
  await page.goto("/kunder/ny");
  await page.getByLabel("Kundenavn").fill(customer);
  await expect(page.getByLabel("Ikke udfyldt")).toBeChecked();
  await page.getByLabel(rival).check();
  await expect(page.getByLabel("Kender leverandørerne:")).toBeChecked();
  await page.getByLabel("Konkurrent 1", { exact: true }).check();
  await page.getByLabel("Egen produktion").check();
  await page.getByLabel("Hovedleverandør (valgfri)").selectOption({ label: rival });
  await page.getByLabel("Bemærkning om leverandører").fill("De har ca. halvdelen");
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  const cardUrl = page.url().replace(/\?.*$/, "");
  await page.getByRole("tab", { name: "Stamdata" }).click();
  await expect(page.getByTestId("card-competitors")).toHaveText(`${rival} (hovedleverandør), Konkurrent 1, Egen produktion`);
  await expect(page.locator("main").getByText("De har ca. halvdelen")).toBeVisible();

  // The list filter finds the customer by competitor
  await page.goto(`/kunder?q=${encodeURIComponent(customer)}`);
  if (info.project.name === "mobil") await page.getByRole("button", { name: "Filtre" }).click();
  await page.getByRole("combobox", { name: "Konkurrent", exact: true }).selectOption({ label: rival });
  await expect(page).toHaveURL(/konkurrent=/);
  await expect(page.locator("main").getByRole("link", { name: customer }).first()).toBeVisible();
  await page.getByRole("combobox", { name: "Konkurrent", exact: true }).selectOption({ label: "Vi er eneleverandør" });
  await expect(page).toHaveURL(/konkurrent=ene/);
  await expect(page.locator("main").getByRole("link", { name: customer })).toHaveCount(0);

  // Indstillinger counts the customer, and the competitor cannot be deleted
  await page.goto("/indstillinger");
  const row = page.getByTestId("competitor-row").filter({ has: page.locator(`input[value="${rival}"]`) });
  await expect(row.getByRole("link", { name: `Vis kunder med ${rival}` })).toHaveText("1 kunde");
  await expect(row.getByRole("button", { name: "Slet" })).toHaveCount(0);

  // "Ved ikke" clears the ticks
  await page.goto(`${cardUrl}/rediger`);
  await page.getByLabel("Ved ikke / ikke kendt").check();
  await expect(page.getByLabel(rival)).not.toBeChecked();
  await expect(page.getByLabel("Egen produktion")).not.toBeChecked();
  await page.locator("main").getByRole("button", { name: "Gem" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  await page.getByRole("tab", { name: "Stamdata" }).click();
  await expect(page.getByTestId("card-competitors")).toHaveText("Ved ikke / ikke kendt");

  // Now unused: deactivate, activate and delete it
  await page.goto("/indstillinger");
  await expect(row.getByText("0 kunder")).toBeVisible();
  await row.getByRole("button", { name: "Deaktivér" }).click();
  await expect(row.getByText("Inaktiv")).toBeVisible();
  await row.getByRole("button", { name: "Aktivér" }).click();
  await expect(row.getByText("Inaktiv")).toHaveCount(0);
  await row.getByRole("button", { name: "Slet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet" }).click();
  await expect(page.getByTestId("competitor-row").filter({ has: page.locator(`input[value="${rival}"]`) })).toHaveCount(0);
});
