// End-to-end checks run in CI (.github/workflows/e2e.yml) against `next start`.
// Public suite always runs; the signed-in suite runs only when HML test secrets exist.
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.mjs$/,
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure", locale: "pt-BR", timezoneId: "America/Sao_Paulo" },
  projects: [
    { name: "android", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  // Runs from the repo root, where `next build` left .next/.
  webServer: { command: `npx next start -p ${port}`, cwd: "..", url: `http://127.0.0.1:${port}/sonhos`, timeout: 120_000, reuseExistingServer: false },
});
