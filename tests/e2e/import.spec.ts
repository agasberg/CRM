import path from "node:path";
import { expect, test } from "@playwright/test";
import { passTwoFactor } from "./two-factor";

test.describe("Excel import", () => {
  test.skip(({ isMobile }) => isMobile, "Import is a desktop task");

  test("import the sample file, then roll it back", async ({ page }) => {
    await page.goto("/import");
    await page.getByLabel("E-mail").fill("admin@example.com");
    await page.getByLabel("Adgangskode").fill("Admin12345");
    await page.getByRole("button", { name: "Log ind" }).click();
    await passTwoFactor(page);
    await expect(page.getByRole("heading", { name: "Importér kunder fra Excel" })).toBeVisible();

    await page.locator("#import-file").setInputFiles(path.join(__dirname, "../fixtures/import-eksempel.xlsx"));

    // Sheets and automatic column mapping
    await expect(page.getByText("Benelux (28 rækker)")).toBeVisible();
    await expect(page.getByLabel("Felt for kolonnen Navn")).toHaveValue("name");
    await expect(page.getByLabel("Felt for kolonnen Rating           A-B-C")).toHaveValue("customer_class");
    await expect(page.getByLabel("Felt for kolonnen Frequency")).toHaveValue("ignore");

    await page.getByRole("button", { name: "Kontrollér rækkerne" }).click();
    await expect(page.getByRole("tab", { name: /Fejl \(1\)/ })).toBeVisible();
    await page.getByRole("tab", { name: /Fejl/ }).click();
    await expect(page.getByText("Kundenavn mangler")).toBeVisible();
    await page.getByRole("tab", { name: /Dubletter/ }).click();
    await expect(page.getByText(/samme (CVR\/reg\.nr\.|navn) som række/).first()).toBeVisible();

    const importButton = page.getByRole("button", { name: /^Importér \d+ kunder$/ });
    const count = Number((await importButton.textContent())!.match(/\d+/)![0]);
    expect(count).toBeGreaterThan(50);
    await importButton.click();
    await expect(page.getByText(`${count} kunder er importeret.`)).toBeVisible({ timeout: 30_000 });

    // Roll back from the history
    const history = page.getByRole("table", { name: "Tidligere importer" });
    await history.getByRole("button", { name: "Rul tilbage" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Rul tilbage" }).click();
    await expect(page.getByText(/er rullet tilbage\. \d+ kunder er fjernet\./)).toBeVisible();
  });
});
