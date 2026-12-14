import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { passTwoFactor } from "./two-factor";

async function loginAndCreateCustomer(page: Page, name: string) {
  await page.goto("/kunder/ny");
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("Admin12345");
  await page.getByRole("button", { name: "Log ind" }).click();
  await passTwoFactor(page);
  await page.getByLabel("Kundenavn").fill(name);
  await page.getByLabel("Status").selectOption("active");
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
}

/** The customer card is split into tabs (Overblik, Kontakter, Salg, Stamdata, Dokumenter). */
async function openTab(page: Page, name: string) {
  await page.locator("main").getByRole("tab", { name: new RegExp(`^${name}`) }).filter({ visible: true }).click();
}

test("contacts, logging, e-mail files, documents and reminders on the customer card", async ({ page }, info) => {
  test.skip(info.project.name === "mobil", "Covered on desktop; the mobile Log button is checked separately");
  const name = `Kortkunde ${Date.now()}`;
  await loginAndCreateCustomer(page, name);
  const main = page.locator("main");

  // Contact person
  await openTab(page, "Kontakter");
  await main.getByRole("button", { name: "Ny kontaktperson" }).click();
  const contactDialog = page.getByRole("dialog");
  await contactDialog.getByLabel("Navn").fill("Peter Jansen");
  await contactDialog.getByLabel("E-mail").fill("peter.jansen@houtbouw-noord.example");
  await contactDialog.getByText("Primær kontakt").click();
  await contactDialog.getByRole("button", { name: "Gem" }).click();
  await expect(main.getByText("Kontaktpersonen er oprettet.")).toBeVisible();

  // Quick log: Log → Telefon → Gem (3 clicks)
  await openTab(page, "Overblik");
  await main.getByRole("button", { name: "Log", exact: true }).first().click();
  const log = page.getByRole("dialog");
  await log.getByText("Telefon", { exact: true }).click();
  const token = `sporord${Date.now()}`;
  await log.getByLabel("Referat / mødenoter").fill(`Aftalte prøvelevering af fyr ${token}`);
  await log.getByText("Peter Jansen").click();
  await log.getByRole("button", { name: "Gem" }).click();
  await expect(main.getByText("Aftalte prøvelevering af fyr")).toBeVisible();
  await expect(main.getByText("med Peter Jansen")).toBeVisible();

  // Outlook e-mail → interaction on the timeline, linked to the contact by e-mail address
  await main.locator('input[accept=".msg,.eml"]').setInputFiles(path.join(__dirname, "../fixtures/eksempel.msg"));
  await expect(main.getByText(/E-mailen "Tilbud på fyrretræ – uge 49" er lagt på tidslinjen/)).toBeVisible({ timeout: 20_000 });
  await expect(main.getByText("E-mail · Tilbud på fyrretræ – uge 49")).toBeVisible();
  await expect(main.getByText("Peter Jansen <peter.jansen@houtbouw-noord.example>")).toBeVisible();

  // Document upload (PDF) and a disguised file that must be rejected
  await openTab(page, "Dokumenter");
  await main.getByLabel("Kategori").selectOption("agreement");
  await main.locator(`input[type=file][multiple]:not([accept=".msg,.eml"])`).last().setInputFiles([
    { name: "Rammeaftale 2027.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") },
    { name: "faktura.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ this is not a pdf") },
  ]);
  await expect(main.getByText("Rammeaftale 2027.pdf er gemt.")).toBeVisible({ timeout: 20_000 });
  await expect(main.getByText("faktura.pdf: indholdet passer ikke til filtypen, så filen er afvist.")).toBeVisible();
  await expect(main.getByRole("button", { name: "Rammeaftale 2027.pdf", exact: true })).toBeVisible();

  // Reminder: create, then complete and log it
  await openTab(page, "Overblik");
  await main.getByRole("button", { name: "Ny påmindelse" }).click();
  await main.getByLabel("Hvad skal du gøre?").fill("Ring om prøveleveringen");
  await main.getByRole("button", { name: "Gem påmindelse" }).click();
  await expect(main.getByText("Ring: Ring om prøveleveringen")).toBeVisible();
  await main.getByRole("button", { name: "Markér som udført: Ring om prøveleveringen" }).click();
  await main.getByRole("button", { name: "Udført og log som Telefon" }).click();
  await expect(main.getByText("Udført og logget som Telefon.")).toBeVisible();

  // Physical visit resets the visit clock
  await main.getByRole("button", { name: "Log", exact: true }).first().click();
  await page.getByRole("dialog").getByText("Fysisk besøg", { exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Gem" }).click();
  await expect(main.getByText("Beregnet ud fra", { exact: false }).or(main.getByText("Beregnet"))).toBeVisible();

  // The customer list search also finds words in the timeline (minutes and notes)
  await page.goto(`/kunder?q=${token}`);
  await expect(page.getByText("1 kunde")).toBeVisible();
  await expect(page.locator("main").getByText("Fundet i tidslinjen").filter({ visible: true }).first()).toBeVisible();

  // Calendar file for the open reminder of a fresh task
  const response = await page.request.get("/api/kalender/mine");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/calendar");
  expect(await response.text()).toContain("BEGIN:VCALENDAR");
});

test("the Log button floats on phones", async ({ page }, info) => {
  test.skip(info.project.name !== "mobil", "Phone only");
  const name = `Mobilkunde ${Date.now()}`;
  await loginAndCreateCustomer(page, name);
  await page.getByRole("button", { name: "Log", exact: true }).last().click();
  await page.getByRole("dialog").getByText("Note", { exact: true }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "Note" }).fill("Noteret fra telefonen");
  await page.getByRole("dialog").getByRole("button", { name: "Gem" }).click();
  await expect(page.locator("main").getByText("Noteret fra telefonen")).toBeVisible();
});
