import { expect, test, type Page } from "@playwright/test";
import { totpCode } from "../totp";
import { passTwoFactor, typeCode } from "./two-factor";

/**
 * Fase 10: invite a colleague, they create their login and set up 2FA, the admin
 * changes and deactivates them, hands customers over, resets their 2FA,
 * and "Glemt adgangskode" works.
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

/** On the forced setup page: read the secret shown next to the QR code and confirm with a code. */
async function setUpApp(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/login\/2fa\/opsaet/);
  await expect(page.getByRole("heading", { name: "Opsæt totrinsbekræftelse" })).toBeVisible();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await typeCode(page, "#totp_code", secret);
  return secret;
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
  test.setTimeout(120_000); // a reused app code means waiting for the next one (30 seconds)
  const stamp = Date.now();
  const email = `kollega-${stamp}@firma.example`;
  const name = `Ny Kollega ${stamp}`;

  // Admin invites
  await loginAs(page, "admin@example.com", "Admin12345");
  await passTwoFactor(page);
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
  // Everyone must use 2FA: a new user sets up the app before getting in.
  let secret = await setUpApp(colleague);
  await expect(colleague).toHaveURL(/\/i-dag/);
  await expect(colleague.getByText(name).filter({ visible: true }).first()).toBeVisible();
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
  // With 2FA, changing the password also needs the app code.
  await colleague.getByLabel("Kode fra godkendelses-appen").fill(totpCode(secret));
  await colleague.getByRole("button", { name: "Gem ny adgangskode" }).click();
  await expect(colleague).toHaveURL(/\/i-dag/);

  // Lost phone: the admin resets the colleague's 2FA. They are logged out at once
  // and set up a new app at the next login.
  await page.goto("/brugere");
  const row = page.getByRole("row").filter({ hasText: email });
  await row.getByRole("button", { name: "Nulstil 2FA" }).click();
  await page.getByRole("dialog", { name: `Nulstil 2FA for ${name}?` }).getByRole("button", { name: "Nulstil 2FA" }).click();
  await expect(row.getByText("2FA ikke sat op")).toBeVisible();
  await colleague.goto("/i-dag");
  await expect(colleague).toHaveURL(/\/login\?fejl=adgang/);
  await loginAs(colleague, email, "Kollega67890");
  secret = await setUpApp(colleague);
  await expect(colleague).toHaveURL(/\/i-dag/);

  // New phone: the colleague moves the app under Min konto; the old codes stop working.
  await colleague.goto("/konto");
  await colleague.getByRole("button", { name: "Skift til ny telefon" }).click();
  const newSecret = (await colleague.getByTestId("totp-secret").textContent())!.trim();
  await colleague.getByLabel("Kode fra appen").fill(totpCode(newSecret));
  await colleague.getByRole("button", { name: "Bekræft ny telefon" }).click();
  await expect(colleague.getByText("Den nye telefon er sat op.")).toBeVisible();
  secret = newSecret;

  // Admin renames and deactivates the colleague; they can no longer get in
  await page.getByRole("button", { name: `Rediger ${name}` }).click();
  const edit = page.getByRole("dialog", { name: `Rediger ${name}` });
  await edit.getByLabel("Adgang").selectOption("false");
  await edit.getByRole("button", { name: "Gem" }).click();
  await expect(edit.getByText(`${name} er gemt.`)).toBeVisible();
  await colleague.context().clearCookies();
  await loginAs(colleague, email, "Kollega67890");
  await colleague.waitForURL(/\/login\/2fa/);
  await colleague.locator("#code").fill(totpCode(secret));
  await colleague.locator("#code").press("Enter");
  await expect(colleague.getByText("Din bruger har ikke adgang.")).toBeVisible();
  await ctx.close();

  // Clean up the customer
  await page.goto(customerUrl);
  await page.locator("main").getByRole("button", { name: "Slet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet kunde" }).click();
  await expect(page.getByText("Kunden er slettet.")).toBeVisible();
});

test("admins cannot remove their own admin access or reset their own 2FA", async ({ page }) => {
  await loginAs(page, "admin@example.com", "Admin12345");
  await passTwoFactor(page);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto("/brugere");
  await page.getByRole("button", { name: "Rediger Demo Salgschef" }).click();
  await expect(page.getByRole("dialog").getByLabel("Rolle")).toBeDisabled();
  const me = page.getByRole("row").filter({ hasText: "admin@example.com" });
  await expect(me.getByRole("button", { name: "Nulstil 2FA" })).toHaveCount(0);
});
