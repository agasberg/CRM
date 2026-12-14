import ExcelJS from "exceljs";
import { expect, test, type Page } from "@playwright/test";
import { passTwoFactor } from "./two-factor";

async function login(page: Page) {
  await page.goto("/kunder");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("Admin12345");
  await page.getByRole("button", { name: "Log ind" }).click();
  await passTwoFactor(page);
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
  await page.locator("main").getByRole("tab", { name: "Stamdata" }).filter({ visible: true }).click();
  await expect(page.getByText("1.250.000 kr.").filter({ visible: true })).toBeVisible();

  // Quick edit of "Vigtig info og aftaler" directly on the card
  await page.getByRole("region", { name: "Vigtig info og aftaler" }).getByRole("button", { name: "Rediger" }).click();
  await page.getByRole("region", { name: "Vigtig info og aftaler" }).getByRole("textbox").fill("Aftale om fragtfri levering");
  await page.getByRole("button", { name: "Gem", exact: true }).click();
  await expect(page.getByText("Aftale om fragtfri levering")).toBeVisible();

  // Meeting preparation page (print / PDF)
  await page.locator("main").getByRole("link", { name: "Mødeforberedelse" }).filter({ visible: true }).click();
  await expect(page.getByText(/^Mødeforberedelse ·/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vigtigt at vide" })).toBeVisible();
  await expect(page.getByRole("article").getByText("Aftale om fragtfri levering")).toBeVisible();
  await expect(page.getByRole("button", { name: "Udskriv / gem som PDF" })).toBeVisible();

  // Search finds it, and the Excel export contains exactly the filtered list
  await page.goto(`/kunder?q=${encodeURIComponent(name)}`);
  await expect(page.getByText("1 kunde")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: /Eksportér til Excel/ }).filter({ visible: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^kunder-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await download.path());
  const sheet = wb.getWorksheet("Kunder")!;
  expect(sheet.rowCount).toBe(2);
  expect(sheet.getRow(2).getCell(1).value).toBe(name);

  // Delete
  await page.getByRole("link", { name }).first().click();
  await page.locator("main").getByRole("button", { name: "Slet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
  await expect(page.getByText("Kunden er slettet.")).toBeVisible();
});

test("overdue and never-visited customers can be filtered", async ({ page }) => {
  await login(page);
  // Never visited come first; the most overdue first when sorted the other way
  // (the test data can hold more than one page of never-visited customers).
  await page.goto("/kunder?besoeg=forfalden&sort=besoeg");
  await expect(page.getByText("Aldrig besøgt", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.goto("/kunder?besoeg=forfalden&sort=besoeg&retning=desc");
  await expect(page.getByText("Forfalden", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("I orden", { exact: true }).filter({ visible: true })).toHaveCount(0);
});

test("customers can be filtered by industry", async ({ page }, info) => {
  await login(page);
  const name = `E2E Branche ${info.project.name} ${Date.now()}`;
  await page.goto("/kunder/ny");
  await page.getByLabel("Kundenavn").fill(name);
  await page.getByLabel("Branche").selectOption("coffins");
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();

  // Choose the industry in the filters (folded away behind "Filtre" on phones)
  await page.goto(`/kunder?q=${encodeURIComponent(name)}`);
  await page.waitForLoadState("networkidle"); // the "Filtre" button works once the page is interactive
  const toggle = page.getByRole("button", { name: /^Filtre/ });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole("combobox", { name: "Branche" }).selectOption({ label: "Kister" });
  await expect(page).toHaveURL(/branche=coffins/);
  const row = page.locator("main").getByRole("link", { name: new RegExp(`^${name}`) }).filter({ visible: true });
  await expect(row).toBeVisible();
  // The industry is shown in the list (a column on computers, under the name on phones)
  await expect(page.locator("main").locator("tr, li").filter({ hasText: name }).filter({ visible: true })).toContainText("Kister");

  // Another industry, or "not filled in", does not show the customer
  if (await toggle.isVisible() && (await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await page.getByRole("combobox", { name: "Branche" }).selectOption({ label: "Møbel" });
  await expect(page).toHaveURL(/branche=furniture/);
  await expect(row).toHaveCount(0);
  await page.goto(`/kunder?q=${encodeURIComponent(name)}&branche=ikke-udfyldt`);
  await expect(page.locator("main").getByRole("link", { name: new RegExp(`^${name}`) }).filter({ visible: true })).toHaveCount(0);

  // Clean up
  await page.goto(`/kunder?q=${encodeURIComponent(name)}`);
  await page.locator("main").getByRole("link", { name: new RegExp(`^${name}`) }).filter({ visible: true }).click();
  await page.locator("main").getByRole("button", { name: "Slet" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
  await expect(page.getByText("Kunden er slettet.")).toBeVisible();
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

test("group of companies: parent, subsidiary, group tab and list filter", async ({ page }, info) => {
  await login(page);
  const stamp = `${info.project.name} ${Date.now()}`;
  const parentName = `E2E Holding ${stamp}`;
  const childName = `E2E Datter ${stamp}`;

  // Parent company
  await page.goto("/kunder/ny");
  await page.getByLabel("Kundenavn").fill(parentName);
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  const parentUrl = page.url().split("?")[0];
  const parentId = parentUrl.split("/").pop()!;

  // Subsidiary with a BC customer number
  await page.goto("/kunder/ny");
  await page.getByLabel("Kundenavn").fill(childName);
  await page.getByLabel("BC-kundenummer").fill(`e2e${Date.now() % 1e9}`);
  await page.getByLabel("Moderselskab (koncern)").selectOption({ label: parentName });
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  await expect(page.getByText("Del af koncern:")).toBeVisible();

  await page.locator("main").getByRole("tab", { name: /Koncern/ }).filter({ visible: true }).click();
  const group = page.getByRole("table", { name: "Selskaber i koncernen" }).filter({ visible: true });
  await expect(group.getByRole("link", { name: parentName })).toBeVisible();
  await expect(group.getByText(childName)).toBeVisible();
  await expect(page.getByText("Koncernen samlet").filter({ visible: true })).toBeVisible();

  // Parent's card knows its subsidiary
  await page.goto(parentUrl);
  await expect(page.getByText("Moderselskab med 1 datterselskab")).toBeVisible();

  // The list can show just this group
  await page.goto(`/kunder?koncern=${parentId}`);
  await expect(page.getByText("2 kunder matcher")).toBeVisible();
  await expect(page.getByText(`Koncern: ${parentName}`).filter({ visible: true })).toBeVisible();

  // Clean up (subsidiary first)
  for (const name of [childName, parentName]) {
    await page.goto(`/kunder?q=${encodeURIComponent(name)}`);
    await page.getByRole("link", { name }).filter({ visible: true }).first().click();
    await page.locator("main").getByRole("button", { name: "Slet" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
    await expect(page.getByText("Kunden er slettet.")).toBeVisible();
  }
});

test("admins see the Business Central log under settings", async ({ page }) => {
  await login(page);
  await page.goto("/indstillinger");
  await expect(page.getByRole("heading", { name: "Business Central", exact: true })).toBeVisible();
  await expect(page.getByRole("table", { name: "Seneste kørsler med Business Central" })).toBeVisible();
});

test("saved views: save the current filters and open them again", async ({ page }, info) => {
  await login(page);
  const name = `Visning ${info.project.name} ${Date.now()}`;
  await page.goto("/kunder?klasse=A&sort=by");
  await page.getByRole("button", { name: "Gem denne visning" }).click();
  await page.getByRole("dialog").getByLabel("Navn").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Gem visning" }).click();
  await expect(page.getByText(`Visningen "${name}" er gemt.`)).toBeVisible();

  await page.goto("/kunder");
  await page.getByRole("group", { name: "Gemte visninger" }).getByRole("link", { name }).click();
  await expect(page).toHaveURL(/klasse=A/);
  await expect(page).toHaveURL(/sort=by/);
  await page.getByRole("button", { name: `Slet visningen ${name}` }).click();
  await expect(page.getByRole("link", { name })).toHaveCount(0);
});

test("change several customers at once", async ({ page }, info) => {
  await login(page);
  const prefix = `E2E Masse ${info.project.name} ${Date.now()}`;
  for (const n of [1, 2]) {
    await page.goto("/kunder/ny");
    await page.getByLabel("Kundenavn").fill(`${prefix} ${n}`);
    await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
    await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  }
  await page.goto(`/kunder?q=${encodeURIComponent(prefix)}`);
  await page.getByRole("link", { name: "Ret flere på én gang" }).click();
  const bar = page.getByRole("region", { name: "Ret flere kunder på én gang" });
  await page.getByRole("checkbox", { name: `Vælg ${prefix} 1` }).filter({ visible: true }).check();
  await expect(bar.getByText("De valgte (1)")).toBeVisible();
  await bar.getByLabel(/Alle 2 der matcher/).check();
  await bar.getByLabel("Kundeklasse").selectOption("A");
  await bar.getByRole("button", { name: /Opdatér 2 kunder/ }).click();
  await expect(bar.getByText("Ændre klasse: A for 2 kunder?")).toBeVisible();
  await bar.getByRole("button", { name: "Ja, opdatér 2 kunder" }).click();
  await expect(bar.getByText("2 kunder er opdateret.")).toBeVisible();

  await page.goto(`/kunder?q=${encodeURIComponent(prefix)}&klasse=A`);
  await expect(page.getByText("2 kunder matcher")).toBeVisible();

  for (const n of [1, 2]) {
    await page.goto(`/kunder?q=${encodeURIComponent(`${prefix} ${n}`)}`);
    await page.getByRole("link", { name: `${prefix} ${n}` }).filter({ visible: true }).first().click();
    await page.locator("main").getByRole("button", { name: "Slet" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
    await expect(page.getByText("Kunden er slettet.")).toBeVisible();
  }
});

test("visit report per class and account manager", async ({ page }) => {
  await login(page);
  await page.goto("/rapporter");
  await expect(page.getByRole("heading", { name: "Besøg til tiden" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Besøg til tiden pr. kundeansvarlig og klasse" })).toBeVisible();
});

test("admins can export history to Excel from the card and the list", async ({ page }, info) => {
  await login(page);
  const name = `E2E Historik ${info.project.name} ${Date.now()}`;
  await page.goto("/kunder/ny");
  await page.getByLabel("Kundenavn").fill(name);
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();

  // One customer, from the card
  await page.locator("main").getByRole("button", { name: "Historik" }).click();
  const dialog = page.getByRole("dialog", { name: "Eksportér historik" });
  await dialog.getByLabel("I år").check();
  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Hent Excel-fil" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^historik-E2E-Historik-.+\.xlsx$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await download.path());
  expect(wb.worksheets.map((w) => w.name)).toEqual(["Om udtrækket", "Interaktioner", "Salgssager", "Påmindelser og besøg", "Ændringslog"]);
  const log = wb.getWorksheet("Ændringslog")!;
  expect(log.getRow(2).getCell(3).value).toBe(name);
  expect(log.getRow(2).getCell(5).value).toBe("Oprettet");

  // Choosing nothing gives a message instead of a file
  await page.locator("main").getByRole("button", { name: "Historik" }).click();
  for (const part of ["Interaktioner", "Salgssager", "Påmindelser", "Ændringslog"]) await dialog.getByLabel(new RegExp(`^${part}`)).uncheck();
  await dialog.getByRole("button", { name: "Hent Excel-fil" }).click();
  await expect(dialog.getByText("Vælg mindst én ting, der skal med.")).toBeVisible();
  await dialog.getByRole("button", { name: "Annullér" }).click();

  // Everyone matching the list's search, only the change log
  await page.goto(`/kunder?q=${encodeURIComponent(name)}`);
  await page.getByRole("button", { name: "Eksportér historik" }).click();
  for (const part of ["Interaktioner", "Salgssager", "Påmindelser"]) await dialog.getByLabel(new RegExp(`^${part}`)).uncheck();
  const [listDownload] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Hent Excel-fil" }).click()]);
  const wb2 = new ExcelJS.Workbook();
  await wb2.xlsx.readFile(await listDownload.path());
  expect(wb2.worksheets.map((w) => w.name)).toEqual(["Om udtrækket", "Ændringslog"]);
  const infoText = wb2.getWorksheet("Om udtrækket")!.getSheetValues().flat().join(" ");
  expect(infoText).toContain(`Søgning: "${name}"`);

  // The export itself is in the change log
  await page.goto("/aendringslog");
  await expect(page.getByRole("cell", { name: "Eksporteret" }).first()).toBeVisible();

  await page.goto(`/kunder?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name }).filter({ visible: true }).first().click();
  await page.locator("main").getByRole("button", { name: "Slet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
  await expect(page.getByText("Kunden er slettet.")).toBeVisible();
});
