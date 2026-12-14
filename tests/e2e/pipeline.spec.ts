import { expect, test, type Page } from "@playwright/test";
import { passTwoFactor } from "./two-factor";

async function login(page: Page, to: string) {
  await page.goto(to);
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("Admin12345");
  await page.getByRole("button", { name: "Log ind" }).click();
  await passTwoFactor(page);
  await expect(page.getByRole("heading", { name: "Log ind" })).toHaveCount(0);
}

test.describe("pipeline", () => {
  test.skip(({ isMobile }) => isMobile, "Board drag and drop is a desktop task; phones use 'Flyt til'");

  test("lead → opportunity → won on the customer card, with the required fields", async ({ page }) => {
    await login(page, "/kunder/ny");
    const customer = `Salgskunde ${Date.now()}`;
    await page.getByLabel("Kundenavn").fill(customer);
    await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
    await expect(page.getByText("Kunden er gemt.")).toBeVisible();
    const main = page.locator("main");

    await main.getByRole("tab", { name: /^Salg/ }).filter({ visible: true }).click();
    await main.getByRole("button", { name: "Ny salgssag" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Titel").fill("Prøvelevering fyr");
    await expect(dialog.getByLabel("Valuta")).toHaveValue("DKK");
    await dialog.getByLabel("Valuta").selectOption("EUR");
    await dialog.getByRole("button", { name: "Gem" }).click();
    await expect(main.getByText("Salgssagen er oprettet.")).toBeVisible();

    // Opportunity requires amount, quote date and expected close date
    await main.getByRole("button", { name: "Gør til salgsmulighed" }).click();
    const move = page.getByRole("dialog");
    await move.getByLabel("Dato for tilbud").fill("");
    await move.getByRole("button", { name: "Flyt" }).click();
    await expect(move.getByText("Beløb er påkrævet for en salgsmulighed")).toBeVisible();
    await expect(move.getByText("Forventet lukkedato er påkrævet")).toBeVisible();
    await move.getByLabel("Beløb (EUR)").fill("250.000");
    await move.getByLabel("Dato for tilbud").fill("2026-11-20");
    await move.getByLabel("Forventet lukkedato").fill("2027-01-31");
    await move.getByRole("button", { name: "Flyt" }).click();
    await expect(main.getByText("Prøvelevering fyr: Flyttet til Salgsmulighed.")).toBeVisible();
    await expect(main.getByText("250.000 EUR").filter({ visible: true })).toBeVisible();

    // Lost needs a reason; won needs the final amount (pre-filled with the quote)
    await main.getByRole("button", { name: "Afslut" }).click();
    const close = page.getByRole("dialog");
    await close.getByText("Tabt", { exact: true }).click();
    await close.getByRole("button", { name: "Afslut sag" }).click();
    await expect(close.getByText("Skriv en kort årsag")).toBeVisible();
    await close.getByText("Vundet", { exact: true }).click();
    await expect(close.getByLabel("Endeligt beløb (EUR)")).toHaveValue("250.000");
    await close.getByRole("button", { name: "Afslut sag" }).click();
    await expect(main.getByText("Prøvelevering fyr: Afsluttet som vundet.")).toBeVisible();
  });

  test("board: drag a lead to Salgsmulighed, list view and front page", async ({ page }) => {
    await login(page, "/pipeline");
    await expect(page.getByRole("heading", { name: "Pipeline", level: 1 })).toBeVisible();
    const main = page.locator("main");

    await main.getByRole("button", { name: "Ny salgssag" }).click();
    const dialog = page.getByRole("dialog");
    const title = `Tavlesag ${Date.now()}`;
    await dialog.getByLabel("Titel").fill(title);
    await dialog.getByLabel("Kunde").selectOption({ index: 1 });
    await dialog.getByRole("button", { name: "Gem" }).click();
    await expect(main.getByText("Salgssagen er oprettet.")).toBeVisible();

    const card = main.getByRole("listitem").filter({ hasText: title });
    // Wait until the refreshed board has settled (cards are re-sorted after saving).
    await page.waitForLoadState("networkidle");
    await expect(card).toBeVisible();
    // Drag with the mouse step by step, like a user (Playwright's dragTo can pick
    // up the wrong card when the page scrolls during the drag).
    const handle = card.getByRole("paragraph").filter({ hasText: title });
    await handle.scrollIntoViewIfNeeded();
    const from = (await handle.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    const to = (await main.getByRole("region", { name: /Salgsmulighed/ }).boundingBox())!;
    await page.mouse.move(to.x + 60, to.y + 60, { steps: 8 });
    await page.mouse.up();
    const move = page.getByRole("dialog");
    await move.getByLabel(/^Beløb \(/).fill("90.000");
    await move.getByLabel("Forventet lukkedato").fill("2027-02-28");
    await move.getByRole("button", { name: "Flyt" }).click();
    await expect(main.getByText(`${title}: Flyttet til Salgsmulighed.`)).toBeVisible();
    await expect(main.getByRole("region", { name: /Salgsmulighed/ }).getByRole("paragraph").filter({ hasText: title })).toBeVisible();

    await page.getByRole("link", { name: "Liste" }).click();
    await expect(page.getByRole("table", { name: "Salgssager" }).getByRole("cell", { name: title, exact: true })).toBeVisible();

    await page.goto("/i-dag?vis=alle");
    const opps = page.locator("section").filter({ has: page.getByRole("heading", { name: "Åbne salgsmuligheder" }) });
    await expect(opps.getByRole("link", { name: "Se hele pipelinen" })).toBeVisible();
  });
});
