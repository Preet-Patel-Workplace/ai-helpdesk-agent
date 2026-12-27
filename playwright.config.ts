import { defineConfig, devices } from "@playwright/test";

// These tests open the real app in a browser. They need a build first:
//   npm run build && npm run test:e2e
const PORT = 3100;

const testSettings = {
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://helpdesk:helpdesk@localhost:5432/helpdesk_test",
  BETTER_AUTH_URL: `http://localhost:${PORT}`,
  BETTER_AUTH_SECRET: "only-for-tests-only-for-tests-only-for-tests",
  ANTHROPIC_API_KEY: "", // no AI in these tests, so they are free and always give the same answer
  OWNER_EMAIL: "site-owner@test.example",
  COMPANY_NAME: "Owner Company",
  EMAIL_OUTBOX_DIR: ".outbox", // emails are saved here instead of being sent
};

// The tests themselves also talk to the test database.
Object.assign(process.env, testSettings);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/sign-in`,
    env: testSettings,
  },
  projects: [
    {
      name: "chrome",
      // Set CHROME_PATH only if you want to use a browser that is already installed.
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath: process.env.CHROME_PATH } },
    },
    // Firefox and Safari's engine run on GitHub, where they are installed.
    ...(process.env.CI
      ? [
          { name: "firefox", use: devices["Desktop Firefox"] },
          { name: "safari", use: devices["Desktop Safari"] },
        ]
      : []),
  ],
});
