import { expect, test, type Page } from "@playwright/test";
import { passTwoFactor } from "./two-factor";

async function login(page: Page, to: string) {
  await page.goto(to);
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("Admin12345");
  await page.getByRole("button", { name: "Log ind" }).click();
  await passTwoFactor(page);
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Log ind" })).toHaveCount(0);
}

async function newActiveCustomer(page: Page, name: string, cls = "A") {
  await page.goto("/kunder/ny");
  await page.getByLabel("Kundenavn").fill(name);
  await page.getByLabel("Status").selectOption("active");
  await page.getByLabel("Kundeklasse").selectOption(cls);
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
}

test.describe("visits and the front page", () => {
  test.skip(({ isMobile }) => isMobile, "Desktop flow; mobile layout is checked in the other specs");

  test("front page: KPIs, calendar, suggestions and planning a visit", async ({ page }) => {
    await login(page, "/");
    await expect(page).toHaveURL(/\/i-dag/);
    await expect(page.getByRole("heading", { name: "I dag", level: 1 })).toBeVisible();
    await expect(page.getByText("Besøg der mangler")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Min dag" })).toBeVisible();
    await expect(page.getByRole("grid")).toBeVisible();

    const name = `Forslagskunde ${Date.now()}`;
    await newActiveCustomer(page, name);
    await page.goto("/i-dag");
    await page.waitForLoadState("networkidle"); // buttons work once the page is interactive
    const suggestions = page.locator("section").filter({ has: page.getByRole("heading", { name: "Forslag til kontakt" }) });
    // Never visited customers come first; show all to be sure ours is listed.
    const showAll = suggestions.getByRole("button", { name: /Vis alle/ });
    if (await showAll.isVisible()) await showAll.click();
    await suggestions.getByRole("button", { name: `Planlæg besøg hos ${name}` }).click();
    await suggestions.getByRole("button", { name: "Gem" }).click();
    await expect(page.getByText(`Besøg hos ${name} er planlagt til`)).toBeVisible();
    const planned = page.locator("section").filter({ has: page.getByRole("heading", { name: "Planlagte besøg" }) });
    // Only 5 visits are shown at first
    const allPlanned = planned.getByRole("button", { name: /Vis alle/ });
    if (await allPlanned.isVisible()) await allPlanned.click();
    await expect(planned.getByRole("link", { name })).toBeVisible();
  });

  test("front page: new task from the calendar, for a customer or just for yourself", async ({ page }) => {
    const name = `Opgavekunde ${Date.now()}`;
    await login(page, "/");
    await newActiveCustomer(page, name, "C");
    await page.goto("/i-dag");
    await page.waitForLoadState("networkidle");
    // New tasks for today show up under "Min dag"
    const tasks = page.locator("section").filter({ has: page.getByRole("heading", { name: "Min dag" }) });

    // A private reminder (no customer)
    const privateNote = `Husk selvangivelsen ${Date.now()}`;
    await page.getByRole("button", { name: "Ny opgave" }).click();
    const dialog = page.getByRole("dialog", { name: "Ny opgave" });
    await dialog.getByRole("button", { name: "Opret opgave" }).click();
    await expect(dialog.getByText("Skriv hvad du skal gøre")).toBeVisible();
    await dialog.getByLabel("Beskrivelse").fill(privateNote);
    await dialog.getByRole("button", { name: "Opret opgave" }).click();
    await expect(page.getByText(/Opgaven er oprettet til/)).toBeVisible();
    await page.waitForLoadState("networkidle");
    // The day shows 5 reminders at first
    const showDay = tasks.getByRole("button", { name: /^Vis alle \(/ });
    if (await showDay.isVisible()) await showDay.click();
    const privateRow = tasks.getByRole("listitem").filter({ hasText: privateNote });
    await expect(privateRow).toContainText("Påmindelse:");
    await expect(privateRow).toContainText("Til mig selv");

    // A quote reminder for a customer shows up on the customer card too
    const quoteNote = `Tilbud på fyr ${Date.now()}`;
    await page.getByRole("button", { name: "Ny opgave" }).click();
    await dialog.getByLabel("Hvad skal gøres?").selectOption("quote");
    await dialog.getByLabel("Kunde (valgfri)").selectOption({ label: name });
    await dialog.getByLabel("Beskrivelse").fill(quoteNote);
    await dialog.getByRole("button", { name: "Opret opgave" }).click();
    await expect(dialog).toBeHidden();
    await page.waitForLoadState("networkidle");
    if (await showDay.isVisible()) await showDay.click();
    const quoteRow = tasks.getByRole("listitem").filter({ hasText: quoteNote });
    await expect(quoteRow.getByRole("link", { name })).toBeVisible();

    // Private reminders can only be marked done (there is no timeline to log on)
    await privateRow.getByRole("button", { name: `Markér som udført: ${privateNote}` }).click();
    await expect(privateRow.getByRole("button", { name: /Udført og log/ })).toHaveCount(0);
    await privateRow.getByRole("button", { name: "Markér som udført", exact: true }).click();
    // Done tasks stay on the day, struck through and without the button
    await expect(privateRow).toContainText("Udført:");
    await expect(privateRow.getByRole("button", { name: /Markér som udført/ })).toHaveCount(0);

    await quoteRow.getByRole("link", { name }).click();
    await expect(page).toHaveURL(/\/kunder\//);
    await expect(page.getByText(`Send tilbud: ${quoteNote}`).filter({ visible: true })).toBeVisible();
  });

  test("logging a physical visit completes the planned visit; exemption and settings", async ({ page }) => {
    await login(page, "/kunder");
    const name = `Besøgskunde ${Date.now()}`;
    await newActiveCustomer(page, name, "B");
    const main = page.locator("main");
    await expect(main.getByText("Aldrig besøgt").first()).toBeVisible();

    // Plan a visit on the card
    await main.getByRole("button", { name: "Planlæg besøg" }).click();
    await main.getByRole("button", { name: "Planlæg", exact: true }).click();
    await expect(main.getByText("Besøget er planlagt.")).toBeVisible();
    await expect(main.getByText("Planlagt", { exact: true }).first()).toBeVisible();

    // Log the physical visit: the planned visit is completed (checkbox on by default)
    await main.getByRole("button", { name: "Log", exact: true }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Fysisk besøg", { exact: true }).click();
    await expect(dialog.getByText(/Markér det planlagte besøg .* som gennemført/)).toBeVisible();
    await dialog.getByRole("button", { name: "Gem" }).click();
    await expect(main.getByText("Det planlagte besøg er markeret som gennemført.").first()).toBeVisible();
    await expect(main.getByText(/Beregnet: seneste besøg \+ 6 mdr\. \(klasse B\)/)).toBeVisible();

    // "Ingen faste besøg" requires a reason
    await main.getByRole("link", { name: "Rediger" }).click();
    await expect(page).toHaveURL(/\/rediger/);
    await expect(page.getByRole("heading", { name: "Besøgsfrekvens" })).toBeVisible();
    await page.getByLabel("Faste besøg").selectOption("none");
    await page.locator("main").getByRole("button", { name: "Gem ændringer" }).click();
    await expect(page.getByText("Vælg en årsag")).toBeVisible();
    await page.getByLabel("Årsag").selectOption("geography");
    await page.locator("main").getByRole("button", { name: "Gem ændringer" }).click();
    await expect(page.getByText("Ingen faste besøg: Geografi")).toBeVisible();

    // Settings: interval change is validated and saved
    await page.goto("/indstillinger");
    await page.getByLabel("Klasse B").fill("0");
    await page.getByRole("button", { name: "Gem indstillinger" }).click();
    await expect(page.getByText("Mindst 1")).toBeVisible();
    await page.getByLabel("Klasse B").fill("6");
    await page.getByRole("button", { name: "Gem indstillinger" }).click();
    await expect(page.getByText("Indstillingerne er gemt.")).toBeVisible();
  });
});

test("log an interaction from the front page", async ({ page }, info) => {
  await login(page, "/");
  const name = `E2E Forsidelog ${info.project.name} ${Date.now()}`;
  await newActiveCustomer(page, name, "B");
  await page.goto("/i-dag");
  await page.getByRole("button", { name: "Log interaktion" }).click();
  const choose = page.getByRole("dialog", { name: "Log interaktion" });
  await choose.getByLabel("Søg kunde").fill(name);
  await expect(choose.getByText("1 kunde", { exact: true })).toBeVisible();
  await choose.getByRole("button", { name: "Videre" }).click();

  const log = page.getByRole("dialog", { name: `Log interaktion eller note: ${name}` });
  // The date is the day chosen in the calendar: today here
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen" }).format(new Date());
  await expect(log.getByLabel("Dato")).toHaveValue(today);
  await log.getByText("Telefon", { exact: true }).click();
  await log.getByLabel("Emne").fill("Ringede fra forsiden");
  await log.getByRole("button", { name: "Gem" }).click();
  await expect(log).toBeHidden();
  const link = page.getByRole("link", { name: `Åbn kundekortet for ${name}` });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Overblik" }).getByText(/Ringede fra forsiden/)).toBeVisible();

  await page.locator("main").getByRole("button", { name: "Slet" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
  await expect(page.getByText("Kunden er slettet.")).toBeVisible();
});

test("front page: choosing a day in the calendar shows it under Min dag", async ({ page }) => {
  await login(page, "/");
  await expect(page).toHaveURL(/\/i-dag/);
  const myDay = page.locator("section#min-dag");
  await expect(myDay.getByRole("heading", { name: "I dag", level: 3 })).toBeVisible();

  await page.getByRole("link", { name: "Næste måned" }).click();
  await expect(page).toHaveURL(/maaned=/);
  await page.getByRole("grid").getByRole("link", { name: /^15\./ }).click();
  await expect(page).toHaveURL(/dag=\d{4}-\d{2}-15/);
  await expect(myDay.getByRole("heading", { name: /\b15\./, level: 3 })).toBeVisible();
  await expect(page.getByRole("grid").getByRole("link", { name: /^15\./ })).toHaveAttribute("aria-current", "date");
  // Overdue reminders are only shown on today
  await expect(myDay.getByRole("heading", { name: /forfald/ })).toHaveCount(0);

  await myDay.getByRole("link", { name: "Tilbage til i dag" }).click();
  await expect(myDay.getByRole("heading", { name: "I dag", level: 3 })).toBeVisible();
});
