import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { db, schema } from "@/db";
import { createDemoCompany, findDemoUserId, getDisplayEmail } from "@/lib/demo";
import { canGetSignInLink, getPeople } from "@/lib/people";
import { isUnderLimit } from "@/lib/rate-limit";
import { makeCompany } from "./helpers";

test("every visitor gets a separate sample company", async () => {
  const first = await createDemoCompany();
  const second = await createDemoCompany();
  expect(first).not.toBe(second);
  expect(await getPeople(first)).toHaveLength(4);

  const firstAdmin = await findDemoUserId(first, "admin");
  const secondAdmin = await findDemoUserId(second, "admin");
  expect(firstAdmin).not.toBe(secondAdmin);
});

test("sample people get no email, and show a short address", async () => {
  const companyId = await createDemoCompany();
  const people = await getPeople(companyId);
  expect(await canGetSignInLink(people[0].email)).toBe(false);
  expect(people.map((person) => getDisplayEmail(person.email))).toContain("maya@sampleco.example");
});

test("the demo can't open a real company", async () => {
  const admin = await makeCompany();
  expect(await findDemoUserId(admin.organizationId, "admin")).toBeNull();
});

test("sample companies are deleted after a day, and real ones are kept", async () => {
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const table = schema.organizations;
  const oldDemo = await createDemoCompany();
  const real = await makeCompany();
  await db.update(table).set({ createdAt: twoDaysAgo }).where(eq(table.id, oldDemo));
  await db.update(table).set({ createdAt: twoDaysAgo }).where(eq(table.id, real.organizationId));

  await createDemoCompany(); // opening a new demo cleans up old ones
  expect(await db.select().from(table).where(eq(table.id, oldDemo))).toHaveLength(0);
  expect(await db.select().from(table).where(eq(table.id, real.organizationId))).toHaveLength(1);
});

test("the limit blocks extra tries, and starts again when the time is over", async () => {
  const key = "test:" + crypto.randomUUID();
  expect(await isUnderLimit(key, 2, 10)).toBe(true);
  expect(await isUnderLimit(key, 2, 10)).toBe(true);
  expect(await isUnderLimit(key, 2, 10)).toBe(false);

  const past = new Date(Date.now() - 1000);
  await db.update(schema.rateLimits).set({ resetsAt: past }).where(eq(schema.rateLimits.key, key));
  expect(await isUnderLimit(key, 2, 10)).toBe(true);
  expect(await isUnderLimit(key, 2, 10)).toBe(true);
  expect(await isUnderLimit(key, 2, 10)).toBe(false);
});
