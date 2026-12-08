import { expect, test, type Page } from "@playwright/test";

/**
 * Fase 10: invite a colleague, they create their login, the admin changes and
 * deactivates them, hands customers over, and "Glemt adgangskode" works.
 * Reads e-mails from the local mail catcher (Mailpit) that Supabase uses in development.
 */
test.skip(({ isMobile }) => isMobile, "User administration is a desktop task");

const MAILPIT = "http://127.0.0.1:54324";

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Adgangskode").fill(password);
  await page.getByRole("button", { name: "Log ind" }).click();
}

async function latestMailLink(email: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const list = (await res.json()) as { messages: { ID: string }[] };
    if (list.messages.length) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${list.messages[0].ID}`)).json()) as { Text: string };
      const link = msg.Text.match(/https?:\/\/\S+verify\S+/)?.[0];
      if (link) return link.replace(/[)\]>]+$/, "");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No e-mail to ${email}`);
}

test("invite a colleague, change and deactivate them, hand over customers, reset password", async ({ page, browser }) => {
  const stamp = Date.now();
  const email = `kollega-${stamp}@firma.example`;
  const name = `Ny Kollega ${stamp}`;

  // Admin invites
  await loginAs(page, "admin@example.com", "Admin12345");
  await expect(page.getByRole("heading", { name: "Kundeoversigt" }).or(page.getByRole("heading", { name: /God|I dag/ })).first()).toBeVisible();
  await page.goto("/brugere");
  await page.getByRole("button", { name: "Invitér bruger" }).click();
  const dialog = page.getByRole("dialog", { name: "Invitér bruger" });
  await dialog.getByLabel("Navn").fill(name);
  await dialog.getByLabel("E-mail").fill(email);
  await dialog.getByLabel("Rolle").selectOption("sales");
  await dialog.getByRole("button", { name: "Lav invitationslink" }).click();
  const link = await dialog.getByLabel("Invitationslink").inputValue();
  expect(link).toMatch(/\/opret-konto\?token=/);
  await dialog.getByRole("button", { name: "Luk" }).last().click();
  await page.reload();
  await expect(page.getByRole("table", { name: "Åbne invitationer" }).getByText(email)).toBeVisible();

  // The colleague creates their login with the link
  const ctx = await browser.newContext();
  const colleague = await ctx.newPage();
  await colleague.goto(link);
  await expect(colleague.getByText(`Hej ${name}`)).toBeVisible();
  await colleague.getByLabel("Adgangskode", { exact: true }).fill("Kollega12345");
  await colleague.getByLabel("Gentag adgangskode").fill("Kollega12345");
  await colleague.getByRole("button", { name: "Opret adgang" }).click();
  await expect(colleague).toHaveURL(/\/i-dag/);
  await expect(colleague.getByText(name).first()).toBeVisible();
  await expect(colleague.getByRole("link", { name: "Brugere" })).toHaveCount(0); // not an admin

  // The link cannot be used twice
  const other = await browser.newContext();
  const again = await other.newPage();
  await again.goto(link);
  await expect(again.getByText("Linket er ugyldigt, udløbet eller allerede brugt.")).toBeVisible();
  await other.close();

  // Admin makes the colleague account manager of a new customer, then hands it back
  const customer = `E2E Overdrag ${stamp}`;
  await page.goto("/kunder/ny");
  await page.getByLabel("Kundenavn").fill(customer);
  await page.getByLabel("Kundeansvarlig").selectOption({ label: name });
  await page.locator("main").getByRole("button", { name: "Opret kunde" }).click();
  await expect(page.getByText("Kunden er gemt.")).toBeVisible();
  const customerUrl = page.url().split("?")[0];

  await page.goto("/brugere");
  await page.getByRole("button", { name: `Overdrag fra ${name}` }).click();
  const transfer = page.getByRole("dialog", { name: `Overdrag fra ${name}` });
  await transfer.getByLabel("Overdrag til").selectOption({ label: "Demo Salgschef" });
  await transfer.getByRole("button", { name: "Overdrag" }).click();
  await expect(transfer.getByText("Overdraget: 1 kunder")).toBeVisible();
  await transfer.getByRole("button", { name: "Luk" }).last().click();

  // Forgot password (e-mail via Mailpit)
  await colleague.context().clearCookies();
  await colleague.goto("/login");
  await colleague.getByRole("link", { name: "Glemt adgangskode?" }).click();
  await expect(colleague.getByRole("heading", { name: "Glemt adgangskode" })).toBeVisible();
  await colleague.getByLabel("E-mail").fill(email);
  await colleague.getByRole("button", { name: "Send link" }).click();
  await expect(colleague.getByText(/har vi sendt et link/)).toBeVisible();
  await colleague.goto(await latestMailLink(email));
  await expect(colleague.getByRole("heading", { name: "Vælg ny adgangskode" })).toBeVisible();
  await colleague.getByLabel("Ny adgangskode").fill("Kollega67890");
  await colleague.getByLabel("Gentag adgangskode").fill("Kollega67890");
  await colleague.getByRole("button", { name: "Gem ny adgangskode" }).click();
  await expect(colleague).toHaveURL(/\/i-dag/);

  // Admin renames and deactivates the colleague; they can no longer get in
  await page.getByRole("button", { name: `Rediger ${name}` }).click();
  const edit = page.getByRole("dialog", { name: `Rediger ${name}` });
  await edit.getByLabel("Adgang").selectOption("false");
  await edit.getByRole("button", { name: "Gem" }).click();
  await expect(edit.getByText(`${name} er gemt.`)).toBeVisible();
  await colleague.context().clearCookies();
  await loginAs(colleague, email, "Kollega67890");
  await expect(colleague.getByText("Din bruger har ikke adgang.")).toBeVisible();
  await ctx.close();

  // Clean up the customer
  await page.goto(customerUrl);
  await page.locator("main").getByRole("button", { name: "Slet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
  await expect(page.getByText("Kunden er slettet.")).toBeVisible();
});

test("admins cannot remove their own admin access", async ({ page }) => {
  await loginAs(page, "admin@example.com", "Admin12345");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto("/brugere");
  await page.getByRole("button", { name: "Rediger Demo Salgschef" }).click();
  await expect(page.getByRole("dialog").getByLabel("Rolle")).toBeDisabled();
});
