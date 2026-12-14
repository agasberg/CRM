/**
 * Fase 13: the customer map. The address search is the stand-in from
 * scripts/test/fake-geocoder.mjs (knows Kolding, not "Ukendtby"); map pictures
 * are replaced by a plain tile so nothing is fetched from OpenStreetMap.
 */
import { expect, test, type Page } from "@playwright/test";
import { passTwoFactor } from "./two-factor";

const blankTile =
  '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e8e4dc"/></svg>';

async function login(page: Page) {
  await page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: blankTile }));
  await page.goto("/kunder");
  await page.getByLabel("E-mail").fill("admin@example.com");
  await page.getByLabel("Adgangskode").fill("Admin12345");
  await page.getByRole("button", { name: "Log ind" }).click();
  await passTwoFactor(page);
  await expect(page.getByRole("heading", { name: "Kundeoversigt" })).toBeVisible();
}

test("a new customer is placed on the map from its address", async ({ page }, info) => {
  await login(page);
  const name = `E2E Kort ${info.project.name} ${Date.now()}`;

  await page.goto("/kunder/ny");
  await page.getByLabel("Kundenavn").fill(name);
  await page.getByLabel("Gade").fill("Kortvej 1");
  await page.getByLabel("Postnr.").fill("6000");
  await page.getByLabel("By", { exact: true }).fill("Kolding");
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  const cardUrl = page.url().replace(/\?.*$/, "");

  // The lookup runs just after saving; reload until the card links to the map.
  const mapLink = page.locator("main").getByRole("link", { name: "Vis på kort" });
  await expect(async () => {
    await page.reload();
    await expect(mapLink).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  await mapLink.click();
  await expect(page).toHaveURL(/\/kort\?kunde=/);
  await expect(page.locator('[data-testid="customer-map"][data-ready="1"]')).toBeVisible();
  const popup = page.locator(".leaflet-popup");
  await expect(popup.getByText(name)).toBeVisible();
  await expect(popup.getByText(/Kolding · Klasse/)).toBeVisible();
  await expect(popup.getByRole("link", { name: "Rutevejledning" })).toHaveAttribute(
    "href",
    "https://www.google.com/maps/dir/?api=1&destination=Kortvej%201%2C%206000%20Kolding%2C%20DK",
  );
  await popup.getByRole("link", { name: "Åbn kundekort" }).click();
  await expect(page).toHaveURL(cardUrl);

  // An address that cannot be found is shown on the card and listed under the map
  await page.locator("main").getByRole("link", { name: "Rediger" }).filter({ visible: true }).click();
  await page.getByLabel("By", { exact: true }).fill("Ukendtby");
  await page.locator("main").getByRole("button", { name: "Gem" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("Adressen kunne ikke findes på kortet")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  await page.goto(`/kort?q=${encodeURIComponent(name)}`);
  await expect(page.getByText("0 kunder på kortet")).toBeVisible();
  await expect(page.getByText("1 kunde er ikke på kortet")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("Adressen blev ikke fundet");

  // Clean up
  await page.goto(cardUrl);
  await page.locator("main").getByRole("button", { name: "Slet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
  await expect(page.getByText("Kunden er slettet.")).toBeVisible();
});

test("the map uses the same filters as the list", async ({ page }) => {
  await login(page);
  await page.goto("/kunder?klasse=A");
  await page.locator("main").getByRole("link", { name: "Vis på kort" }).click();
  await expect(page).toHaveURL(/\/kort\?klasse=A$/);
  await expect(page.locator('[data-testid="customer-map"][data-ready="1"]')).toBeVisible();
  await expect(page.getByText(/\d+ kunder? på kortet/)).toBeVisible();
  await expect(page.getByText("Farve = besøgsstatus")).toBeVisible();

  // Every dot on the map is a class A customer: open one and check.
  await page.locator("path.leaflet-interactive").first().click({ force: true });
  await expect(page.locator(".leaflet-popup")).toContainText("Klasse A");

  await page.getByRole("link", { name: "Vis som liste" }).click();
  await expect(page).toHaveURL(/\/kunder\?klasse=A$/);
});

test("fase 16: a visit tour with two customers, the route and planned visits", async ({ page }, info) => {
  await login(page);
  const stamp = `E2E Tur ${info.project.name} ${Date.now()}`;
  const cards: string[] = [];
  for (const [n, street] of [[1, "Turvej 1"], [2, "Turvej 2"]] as const) {
    await page.goto("/kunder/ny");
    await page.getByLabel("Kundenavn").fill(`${stamp} ${n}`);
    await page.getByLabel("Gade").fill(street);
    await page.getByLabel("Postnr.").fill("6000");
    await page.getByLabel("By", { exact: true }).fill("Kolding");
    await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
    await expect(page.getByText("Kunden er gemt.")).toBeVisible();
    cards.push(page.url().replace(/\?.*$/, ""));
  }

  // Wait until both are on the map
  await page.evaluate(() => localStorage.removeItem("crm-besoegstur"));
  await expect(async () => {
    await page.goto(`/kort?q=${encodeURIComponent(stamp)}`);
    await expect(page.getByText("2 kunder på kortet")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('[data-testid="customer-map"][data-ready="1"]')).toBeVisible();
  const panel = page.getByTestId("tour-panel");
  await expect(panel).toContainText("Tryk på en kunde på kortet");

  // Add both from their pop-ups
  for (const n of [0, 1]) {
    // The two dots lie close together, so the click is sent to each dot directly.
    await page.locator("path.leaflet-interactive").nth(n).dispatchEvent("click");
    await page.locator(".leaflet-popup").getByRole("button", { name: "Tilføj til besøgstur" }).last().click();
    await expect(page.locator(".leaflet-popup")).toHaveCount(0);
  }
  await expect(panel.getByTestId("tour-stop")).toHaveCount(2);
  await expect(panel).toContainText("2 stop · ca.");
  await expect(page.locator(".crm-tour-stop")).toHaveText(["1", "2"]);

  // Reorder: the second becomes the first
  const second = (await panel.getByTestId("tour-stop").nth(1).getByRole("link").innerText()).trim();
  await panel.getByRole("button", { name: `Flyt ${second} op` }).click();
  await expect(panel.getByTestId("tour-stop").first()).toContainText(second);

  // The route goes to the last stop, through the first
  const href = await panel.getByRole("link", { name: "Åbn ruten i Google Maps" }).getAttribute("href");
  const url = new URL(href!);
  expect(url.searchParams.get("waypoints")).toMatch(/^Turvej [12], 6000 Kolding, DK$/);
  expect(url.searchParams.get("destination")).toMatch(/^Turvej [12], 6000 Kolding, DK$/);

  // The tour survives a reload (kept in the browser)
  await page.reload();
  await expect(panel.getByTestId("tour-stop")).toHaveCount(2);

  // Plan both visits on one day; a second time they are already planned
  await panel.getByLabel("Dato for besøgene").fill("2030-06-14");
  await panel.getByRole("button", { name: "Planlæg 2 besøg" }).click();
  await expect(panel.getByText("2 besøg er planlagt den 14.06.2030.")).toBeVisible();
  await panel.getByRole("button", { name: "Planlæg 2 besøg" }).click();
  await expect(panel.getByText("0 besøg er planlagt den 14.06.2030. 2 havde allerede et besøg den dag.")).toBeVisible();

  // Remove one, then clear
  await panel.getByRole("button", { name: `Fjern ${second} fra turen` }).click();
  await expect(panel.getByTestId("tour-stop")).toHaveCount(1);
  await panel.getByRole("button", { name: "Ryd turen" }).click();
  await expect(panel).toContainText("Tryk på en kunde på kortet");

  for (const card of cards) {
    await page.goto(card);
    await page.locator("main").getByRole("button", { name: "Slet" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
    await expect(page.getByText("Kunden er slettet.")).toBeVisible();
  }
});
