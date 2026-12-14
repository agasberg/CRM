import { expect, test } from "@playwright/test";
import { passTwoFactor } from "./two-factor";

test.describe("GDPR and administration", () => {
  test.skip(({ isMobile }) => isMobile, "Administration is a desktop task");

  test("export, anonymise a contact, recycle bin and change log", async ({ page }) => {
    await page.goto("/kunder/ny");
    await page.getByLabel("E-mail").fill("admin@example.com");
    await page.getByLabel("Adgangskode").fill("Admin12345");
    await page.getByRole("button", { name: "Log ind" }).click();
    await passTwoFactor(page);
    const customer = `GDPR-kunde ${Date.now()}`;
    await page.getByLabel("Kundenavn").fill(customer);
    await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
    await expect(page.getByText("Kunden er gemt.")).toBeVisible();
    const main = page.locator("main");

    // Customer export downloads a JSON file
    const download = page.waitForEvent("download");
    await main.getByRole("link", { name: "Eksportér" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^eksport-kunde-.*\.json$/);

    // Contact person → anonymise
    await main.getByRole("tab", { name: /^Kontakter/ }).filter({ visible: true }).click();
    await main.getByRole("button", { name: "Ny kontaktperson" }).click();
    await page.getByRole("dialog").getByLabel("Navn").fill("Gitte Persondata");
    await page.getByRole("dialog").getByLabel("E-mail").fill("gitte@kunde.example");
    await page.getByRole("dialog").getByRole("button", { name: "Gem" }).click();
    await expect(main.getByText("Kontaktpersonen er oprettet.")).toBeVisible();
    await main.getByRole("button", { name: "Persondata for Gitte Persondata" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/0 interaktioner/)).toBeVisible();
    await dialog.getByRole("button", { name: "Anonymisér" }).click();
    await dialog.getByRole("button", { name: "Ja, anonymisér Gitte Persondata" }).click();
    await expect(main.getByText("Kontaktpersonen er anonymiseret.")).toBeVisible();
    await main.getByRole("button", { name: /Vis 1 kontakt, der er stoppet/ }).click();
    await expect(main.getByRole("button", { name: "Rediger Anonymiseret kontakt" })).toBeVisible();
    await expect(main.getByText("gitte@kunde.example")).toHaveCount(0);

    // Delete the customer → recycle bin → restore
    await main.getByRole("button", { name: "Slet" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
    await expect(page.getByText("Kunden er slettet.")).toBeVisible();
    await page.goto("/papirkurv");
    await page.waitForLoadState("networkidle"); // the button works once the page is interactive
    await page.getByRole("button", { name: `Gendan ${customer}` }).click();
    // The page refreshes after a restore, so the row (and its "Gendannet." text) may vanish quickly.
    await expect(page.getByRole("button", { name: `Gendan ${customer}` })).toHaveCount(0);
    await page.goto("/kunder?q=" + encodeURIComponent(customer));
    await expect(page.getByRole("link", { name: customer }).filter({ visible: true })).toBeVisible();

    // Change log shows the anonymisation without personal data
    await page.goto("/aendringslog?tabel=contacts");
    await expect(page.getByRole("cell", { name: "Anonymiseret" }).first()).toBeVisible();
    await expect(page.getByText("gitte@kunde.example")).toHaveCount(0);
  });
});
