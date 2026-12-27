import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { db, schema } from "@/db";
import { createDemoCompany, findDemoUserId } from "@/lib/demo";
import { getDisplayEmail } from "@/lib/demo-email";
import { canGetSignInLink, cancelInvite, getPeople, invitePerson } from "@/lib/people";
import { isUnderLimit } from "@/lib/rate-limit";
import { makeCompany, newEmail } from "./helpers";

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

test("the same address can be added in many demos and in a real company", async () => {
  const email = newEmail("shared");
  // Two demos first, then a real company
  for (let i = 1; i <= 2; i++) {
    const companyId = await createDemoCompany();
    const admin = { userId: (await findDemoUserId(companyId, "admin"))!, name: "Alex", organizationId: companyId };
    await invitePerson(admin, email, "employee");
    await expect(invitePerson(admin, email, "employee")).rejects.toThrow("already on the list");
    expect((await getPeople(companyId)).map((person) => getDisplayEmail(person.email))).toContain(email);
    expect(await canGetSignInLink(email)).toBe(false);
  }
  const realAdmin = await makeCompany();
  await invitePerson(realAdmin, email, "employee");
  expect(await canGetSignInLink(email)).toBe(true);

  // Real companies still can't share a person, and don't learn why.
  const otherAdmin = await makeCompany();
  await expect(invitePerson(otherAdmin, email, "employee")).rejects.toThrow("can't be invited");
});

test("the activity log shows the short address of someone added in a demo", async () => {
  const companyId = await createDemoCompany();
  const admin = { userId: (await findDemoUserId(companyId, "admin"))!, name: "Alex", organizationId: companyId };
  await invitePerson(admin, "pat@company.com", "employee");
  const person = (await getPeople(companyId)).find((one) => one.email.startsWith("pat@"))!;
  await cancelInvite(admin, person.membershipId);

  const table = schema.auditEvents;
  const events = await db.select().from(table).where(eq(table.organizationId, companyId));
  const summaries = events.map((event) => event.summary);
  expect(summaries).toContain("Invited pat@company.com as Employee");
  expect(summaries).toContain("Cancelled the invite for pat@company.com");
});

test("adding another alex doesn't change who the demo buttons open", async () => {
  const companyId = await createDemoCompany();
  const alexId = (await findDemoUserId(companyId, "admin"))!;
  const admin = { userId: alexId, name: "Alex", organizationId: companyId };
  await invitePerson(admin, "alex@company.com", "employee");
  expect(await findDemoUserId(companyId, "admin")).toBe(alexId);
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
