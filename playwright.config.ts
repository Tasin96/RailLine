import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "on-first-retry",
  },
  webServer: {
    command: "npm run start",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DISABLE_RATE_LIMIT_FOR_TEST: "true",
      ALLOW_TEST_OTP_ECHO: "true",
      ALLOW_DEMO_PAYMENT_SIMULATION: "true",
      BKASH_RECEIVER_NUMBER: "01974872050",
    },
  },
});
