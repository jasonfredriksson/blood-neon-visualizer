import { defineConfig } from "@playwright/test";
import fs from "node:fs";

const systemChrome = "/usr/bin/google-chrome";
const chromePath =
  process.env.CHROME_PATH ?? (fs.existsSync(systemChrome) ? systemChrome : undefined);

export default defineConfig({
  testDir: "./tests",
  timeout: 30000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4173",
    headless: true,
    launchOptions: {
      // CHROME_PATH wins; otherwise use the system Chrome only where it exists (Linux boxes),
      // and fall back to Playwright's bundled Chromium on Windows and macOS.
      ...(chromePath ? { executablePath: chromePath } : {}),
      args: ["--no-sandbox", "--disable-gpu-sandbox"],
    },
  },
  webServer: {
    command: "node scripts/serve-web.mjs",
    port: 4173,
    reuseExistingServer: true,
  },
});
