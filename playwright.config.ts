import { defineConfig, devices } from "@playwright/test";

/**
 * Click-through tests in a real browser.
 * Needs the local database with demo data:  npm run db:reset && npm run db:seed-dev
 * Then:  npm run build && npm run test:e2e
 * Before the tests, the demo users get a new authenticator app (tests/e2e/global-setup.ts),
 * so an app you set up for admin@example.com yourself stops working after a test run.
 * The app is started with a stand-in for the map's address search (scripts/test/fake-geocoder.mjs).
 */
export default defineConfig({
  testDir: "tests/e2e",
  // Gives the demo users an authenticator app (everyone must log in with 2FA).
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  use: { baseURL: "http://localhost:3000", locale: "da-DK", timezoneId: "Europe/Copenhagen" },
  webServer: [
    { command: "node scripts/test/fake-geocoder.mjs", url: "http://127.0.0.1:54399/search", reuseExistingServer: true, timeout: 10_000 },
    {
      command: "npm run start",
      url: "http://localhost:3000/login",
      reuseExistingServer: true,
      timeout: 60_000,
      env: { GEOCODER_URL: "http://127.0.0.1:54399" },
    },
  ],
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "mobil", use: { ...devices["Pixel 7"] } },
  ],
});
