import { expect, test } from "@playwright/test";
import { passTwoFactor } from "./two-factor";

/**
 * Danish and English. The admin's saved language is Danish; the test switches
 * to English and always switches back, so the other tests keep running in Danish.
 */
test.describe("language", () => {
  test.use({ locale: "en-GB", extraHTTPHeaders: { "Accept-Language": "en-GB,en;q=0.9" } });

  test("an English browser gets English on the login page; the saved language wins after login", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Dansk" })).toBeVisible();

    await page.getByLabel("Email").fill("admin@example.com");
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText("Wrong email or password.")).toBeVisible();

    // The code page is still in English; the admin has chosen Danish, so the app
    // switches to Danish once the login is complete.
    await page.getByLabel("Password").fill("Admin12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("heading", { name: "Two-step verification" })).toBeVisible();
    await passTwoFactor(page);
    await expect(page).toHaveURL(/\/i-dag/);
    await expect(page.getByRole("heading", { name: "I dag", level: 1 })).toBeVisible();
  });

  test("switch to English under My account, see English texts and formats, switch back", async ({ page, isMobile }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Dansk" }).click();
    await expect(page.getByLabel("Adgangskode")).toBeVisible();
    await page.getByLabel("E-mail").fill("admin@example.com");
    await page.getByLabel("Adgangskode").fill("Admin12345");
    await page.getByRole("button", { name: "Log ind" }).click();
    await passTwoFactor(page);
    await expect(page.getByRole("heading", { name: "I dag", level: 1 })).toBeVisible();

    try {
      await page.goto("/konto");
      await page.getByRole("button", { name: "English" }).click();
      await expect(page.getByRole("heading", { name: "My account", level: 1 })).toBeVisible();
      await expect(page).toHaveURL(/\/konto$/); // the address stays the same

      // Customer list: English headings, numbers and money in English style
      await page.goto("/kunder");
      await expect(page.getByRole("heading", { name: "Customer overview" })).toBeVisible();
      if (!isMobile) {
        // Phones show cards instead of the table
        const table = page.getByRole("table", { name: "Customers" });
        await expect(table.getByRole("columnheader", { name: /Sales 12 mo\./ })).toBeVisible();
        await expect(table.getByText(/^DKK [\d,]+$/).first()).toBeVisible();
        await expect(page.getByText(/kr\.$/)).toHaveCount(0);
      }

      // A customer card: dates as dd/mm/yyyy, customer data untouched
      const customerHref = () => page.locator('main a[href^="/kunder/"]').evaluateAll((links) =>
        links.map((a) => a.getAttribute("href") ?? "").find((h) => /^\/kunder\/[0-9a-f-]{36}$/.test(h)));
      await expect.poll(customerHref).toBeTruthy(); // the list is streamed in
      await page.goto((await customerHref())!);
      await expect(page.getByRole("heading", { name: "Key info and agreements" })).toBeVisible();
      await expect(page.getByText(/\b\d{2}\/\d{2}\/\d{4}\b/).first()).toBeVisible();

      // Validation messages in English
      await page.goto("/kunder/ny");
      await page.getByRole("button", { name: "Create customer" }).click();
      await expect(page.getByText("Customer name is required").first()).toBeVisible();

      // Admin pages
      await page.goto("/papirkurv");
      await expect(page.getByRole("heading", { name: "Recycle bin", level: 1 })).toBeVisible();
    } finally {
      await page.goto("/konto");
      await page.getByRole("button", { name: /^(Dansk)$/ }).click();
      await expect(page.getByRole("heading", { name: "Min konto", level: 1 })).toBeVisible();
    }
  });
});
