import { afterEach, expect, test, vi } from "vitest";
import { getSiteUrl } from "@/lib/site-url";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("finds the right address on Vercel and on your own computer", () => {
  vi.stubEnv("BETTER_AUTH_URL", undefined);
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "helpdesk.example.com");
  vi.stubEnv("VERCEL_BRANCH_URL", "helpdesk-git-test.vercel.app");

  vi.stubEnv("VERCEL_ENV", "production");
  expect(getSiteUrl()).toBe("https://helpdesk.example.com");

  vi.stubEnv("VERCEL_ENV", "preview");
  expect(getSiteUrl()).toBe("https://helpdesk-git-test.vercel.app");

  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  expect(getSiteUrl()).toBe("http://localhost:3000");
});
