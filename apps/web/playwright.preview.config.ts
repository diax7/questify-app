import { defineConfig, devices } from "@playwright/test";

/**
 * Browser checks of the player app against a running private preview: synthetic data, its own database and inbox. Start
 * it with `EXPEDITION_WORLD=small node scripts/preview-expedition.mjs --build --journal`: the journey counts exact
 * points, and the full world pays double in one stage. Nothing is started here, so a failed run can be opened by hand.
 */
export default defineConfig({
  testDir: "e2e-preview",
  testMatch: "**/*.spec.ts",
  outputDir: ".e2e/preview",
  snapshotPathTemplate: "{testDir}/approved/{arg}{ext}",
  fullyParallel: false,
  // The preview's API limits calls per address: one page at a time.
  workers: 1,
  retries: 0,
  forbidOnly: process.env["CI"] !== undefined,
  reporter: process.env["CI"] === undefined ? "list" : "github",
  use: {
    baseURL: process.env["PREVIEW_ORIGIN"] ?? "http://localhost:3298",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ],
});
