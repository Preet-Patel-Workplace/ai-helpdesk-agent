import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve("src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    env: {
      // A separate database, so tests never touch your own data.
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://helpdesk:helpdesk@localhost:5432/helpdesk_test",
    },
  },
});
