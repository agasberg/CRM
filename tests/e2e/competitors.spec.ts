/**
 * Fase 14: competitors. An admin adds a competitor under Indstillinger, a
 * customer gets it (plus own production) on the edit form, the card and the
 * list filter show it, "Ved ikke" clears the choice, and the unused
 * competitor can then be deleted again.
 */
import { expect, test, type Page } from "@playwright/test";
import { passTwoFactor } from "./two-factor";

async function login(page: Page) {
  await page.goto("/kunder");
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("Admin12345");
  await page.getByRole("button", { name: "Log ind" }).click();
  await passTwoFactor(page);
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

test("fase 15: add and remove a competitor on several customers at once", async ({ page }, info) => {
  await login(page);
  const prefix = `E2E KonkMasse ${info.project.name} ${Date.now()}`;
  for (const n of [1, 2]) {
    await page.goto("/kunder/ny");
    await page.getByLabel("Kundenavn").fill(`${prefix} ${n}`);
    await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
    await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  }
  const q = encodeURIComponent(prefix);
  await page.goto(`/kunder?q=${q}`);
  await page.getByRole("link", { name: "Ret flere på én gang" }).click();
  const bar = page.getByRole("region", { name: "Ret flere kunder på én gang" });
  await bar.getByLabel(/Alle 2 der matcher/).check();
  await bar.getByLabel("Konkurrenter", { exact: true }).selectOption({ label: "Tilføj Konkurrent 3" });
  await bar.getByRole("button", { name: /Opdatér 2 kunder/ }).click();
  await expect(bar.getByText("Ændre konkurrenter: tilføj Konkurrent 3 for 2 kunder?")).toBeVisible();
  await bar.getByRole("button", { name: "Ja, opdatér 2 kunder" }).click();
  await expect(bar.getByText("2 kunder er opdateret.")).toBeVisible();

  // The filter finds both, and the card shows it
  const konk3 = await page.locator("select#konkurrent option", { hasText: /^Konkurrent 3$/ }).getAttribute("value");
  await page.goto(`/kunder?q=${q}&konkurrent=${konk3}`);
  await expect(page.getByText("2 kunder matcher")).toBeVisible();
  await page.getByRole("link", { name: `${prefix} 1` }).filter({ visible: true }).first().click();
  await page.getByRole("tab", { name: "Stamdata" }).click();
  await expect(page.getByTestId("card-competitors")).toHaveText("Konkurrent 3");

  // Remove it again: back to "not filled in"
  await page.goto(`/kunder?q=${q}`);
  await page.getByRole("link", { name: "Ret flere på én gang" }).click();
  await bar.getByLabel(/Alle 2 der matcher/).check();
  await bar.getByLabel("Konkurrenter", { exact: true }).selectOption({ label: "Fjern Konkurrent 3" });
  await bar.getByRole("button", { name: /Opdatér 2 kunder/ }).click();
  await bar.getByRole("button", { name: "Ja, opdatér 2 kunder" }).click();
  await expect(bar.getByText("2 kunder er opdateret.")).toBeVisible();
  await page.goto(`/kunder?q=${q}&konkurrent=ikke-udfyldt`);
  await expect(page.getByText("2 kunder matcher")).toBeVisible();

  for (const n of [1, 2]) {
    await page.goto(`/kunder?q=${encodeURIComponent(`${prefix} ${n}`)}`);
    await page.getByRole("link", { name: `${prefix} ${n}` }).filter({ visible: true }).first().click();
    await page.locator("main").getByRole("button", { name: "Slet" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
    await expect(page.getByText("Kunden er slettet.")).toBeVisible();
  }
});

test("fase 17: competitor report with fill-in rate and links to the list", async ({ page }) => {
  await login(page);
  await page.goto("/rapporter");
  await page.getByRole("navigation", { name: "Rapporter" }).getByRole("link", { name: "Konkurrenter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Konkurrenter" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Aktive kunder", exact: true })).toHaveAttribute("aria-current", "page");
  const table = page.getByRole("table", { name: "Kunder pr. konkurrent" });
  await expect(table.getByRole("row", { name: /Konkurrent 1/ })).toBeVisible();
  await expect(page.getByRole("table", { name: "Udfyldt pr. kundeansvarlig" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Udfyldt og største konkurrent pr. marked" })).toBeVisible();

  await page.getByRole("link", { name: "Aktive og potentielle kunder" }).click();
  await expect(page).toHaveURL(/vis=alle/);
  await expect(page.getByRole("link", { name: "Aktive og potentielle kunder" })).toHaveAttribute("aria-current", "page");

  // "N ikke udfyldt" opens the customer list with that filter
  await page.getByRole("link", { name: "Aktive kunder", exact: true }).click();
  await expect(page.getByRole("link", { name: "Aktive kunder", exact: true })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: /^\d+ ikke udfyldt$/ }).first().click();
  await expect(page.getByRole("heading", { name: "Kundeoversigt" })).toBeVisible();
  await expect(page).toHaveURL(/status=active/);
  await expect(page).toHaveURL(/konkurrent=ikke-udfyldt/);
});
