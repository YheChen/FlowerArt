import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${port}`;
/** Draws on the real GPU of a Mac. Everywhere else, Chromium draws WebGL on the CPU, which is slower but works. */
const args = process.platform === "darwin" ? ["--use-angle=metal"] : [];

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  timeout: 60_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: [["list"]],
  // A click on something that is not there should fail soon and not use up the whole test.
  use: { baseURL, trace: "retain-on-failure", actionTimeout: 10_000, launchOptions: { args } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${port}`,
    // The app has to work without a database. short-link.spec.ts starts a server that has one.
    env: { DATABASE_URL: "" },
    url: `${baseURL}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
