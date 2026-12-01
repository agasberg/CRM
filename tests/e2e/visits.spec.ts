import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, to: string) {
  await page.goto(to);
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("Admin12345");
  await page.getByRole("button", { name: "Log ind" }).click();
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
    await expect(page.getByText("Forfaldne besøg")).toBeVisible();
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
    const planned = page.locator("section").filter({ has: page.getByRole("heading", { name: "Planlagte besøg, næste 30 dage" }) });
    await expect(planned.getByRole("link", { name })).toBeVisible();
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
