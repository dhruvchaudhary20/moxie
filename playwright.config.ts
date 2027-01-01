import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    channel: "chrome",
    headless: true,
    viewport: { width: 390, height: 844 },
    screenshot: "only-on-failure",
    trace: "off",
    launchOptions: { args: ["--use-fake-device-for-media-stream"] },
  },
  webServer: [
    {
      command: "python -m http.server 4173 --bind 127.0.0.1 --directory dist",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 20000,
    },
    {
      command: "node server/index.mjs",
      url: "http://127.0.0.1:8083/api/health",
      env: {
        API_PORT: "8083",
        DATABASE_PATH: ":memory:",
        ALLOWED_ORIGINS: "http://127.0.0.1:4173",
      },
      reuseExistingServer: false,
      timeout: 20000,
    },
  ],
});
