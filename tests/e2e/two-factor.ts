/**
 * Two-factor login in the click-through tests.
 * global-setup.ts gives the demo users an authenticator app and saves the secrets;
 * passTwoFactor types the current app code on the code page.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { totpCode } from "../totp";

export const TEST_USERS = [
  { email: "admin@example.com", password: "Admin12345" },
  { email: "saelger@example.com", password: "Saelger12345" },
];

export const TOTP_FILE = path.join(__dirname, ".auth", "totp.json");

export function totpSecret(email: string): string {
  const secrets = JSON.parse(readFileSync(TOTP_FILE, "utf8")) as Record<string, string>;
  if (!secrets[email]) throw new Error(`No 2FA secret for ${email}`);
  return secrets[email];
}

/** After the password step: wait for the code page and type the code from the "app". */
export async function passTwoFactor(page: Page, emailOrSecret = "admin@example.com") {
  const secret = emailOrSecret.includes("@") ? totpSecret(emailOrSecret) : emailOrSecret;
  await page.waitForURL(/\/login\/2fa/);
  await typeCode(page, "#code", secret);
}

/**
 * Types the current code into a field and submits. A code that was just used can be
 * refused, so on an error it waits for the app's next code (every 30 seconds) once.
 */
export async function typeCode(page: Page, field: string, secret: string) {
  const startUrl = page.url();
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.locator(field).fill(totpCode(secret));
    await page.locator(field).press("Enter");
    const left = await page
      .waitForURL((u) => u.href !== startUrl, { timeout: 8_000 })
      .then(() => true, () => false);
    if (left) {
      // The app loads the page afresh after the code; wait until it is ready to use.
      await page.waitForLoadState("networkidle");
      return;
    }
    await page.waitForTimeout(30_000 - (Date.now() % 30_000) + 500);
  }
  await expect(page).not.toHaveURL(startUrl);
}
