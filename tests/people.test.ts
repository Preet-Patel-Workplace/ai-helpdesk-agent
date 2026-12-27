import { and, eq } from "drizzle-orm";
import { afterEach, expect, test, vi } from "vitest";
import { db, schema } from "@/db";
import {
  allowSignIn,
  canGetSignInLink,
  cancelInvite,
  changeRole,
  createCompany,
  getPeople,
  invitePerson,
  setUpOwnerCompany,
  turnAccessOff,
  turnAccessOn,
} from "@/lib/people";
import { addPerson, getMembership, makeCompany, newEmail } from "./helpers";

afterEach(() => {
  vi.unstubAllEnvs(); // removes the settings that a test has changed
});

async function findByEmail(organizationId: string, email: string) {
  const people = await getPeople(organizationId);
  return people.find((person) => person.email === email)!;
}

test("an invited person can sign in, and becomes active the first time", async () => {
  const admin = await makeCompany();
  const email = newEmail("nina");
  await invitePerson(admin, email, "it_staff");

  const invited = await findByEmail(admin.organizationId, email);
  expect(invited.status).toBe("invited");
  expect(invited.role).toBe("it_staff");
  expect(await canGetSignInLink(email)).toBe(true);

  expect(await allowSignIn(invited.userId)).toBe(true);
  const joined = await findByEmail(admin.organizationId, email);
  expect(joined.status).toBe("active");
});

test("an invite stops working after 7 days", async () => {
  const admin = await makeCompany();
  const email = newEmail("late");
  await invitePerson(admin, email, "employee");
  const person = await findByEmail(admin.organizationId, email);

  const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  await db
    .update(schema.memberships)
    .set({ invitedAt: eightDaysAgo })
    .where(eq(schema.memberships.id, person.membershipId));

  expect(await canGetSignInLink(email)).toBe(false);
  expect(await allowSignIn(person.userId)).toBe(false);
  const expired = await findByEmail(admin.organizationId, email);
  expect(expired.inviteExpired).toBe(true);
});

test("someone who was never invited gets no link", async () => {
  expect(await canGetSignInLink(newEmail("stranger"))).toBe(false);
});

test("the same person can't be invited twice", async () => {
  const admin = await makeCompany();
  const email = newEmail("twice");
  await invitePerson(admin, email, "employee");
  await expect(invitePerson(admin, email, "employee")).rejects.toThrow("already on the list");
});

test("cancelling an invite removes the person", async () => {
  const admin = await makeCompany();
  const email = newEmail("cancelled");
  await invitePerson(admin, email, "employee");
  const person = await findByEmail(admin.organizationId, email);

  await cancelInvite(admin, person.membershipId);
  expect(await findByEmail(admin.organizationId, email)).toBeUndefined();
  expect(await canGetSignInLink(email)).toBe(false);
});

test("turning access off ends the person's sessions and blocks sign-in", async () => {
  const admin = await makeCompany();
  const sam = await addPerson(admin.organizationId, "sam", "it_staff");
  await db.insert(schema.sessions).values({
    token: crypto.randomUUID(),
    userId: sam.userId,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  await turnAccessOff(admin, sam.membershipId);
  const sessions = await db.select().from(schema.sessions).where(eq(schema.sessions.userId, sam.userId));
  expect(sessions).toHaveLength(0);
  expect(await allowSignIn(sam.userId)).toBe(false);

  await turnAccessOn(admin, sam.membershipId);
  expect(await allowSignIn(sam.userId)).toBe(true);
});

test("employees and IT staff can't change people", async () => {
  const admin = await makeCompany();
  const sam = await addPerson(admin.organizationId, "sam", "it_staff");
  const maya = await addPerson(admin.organizationId, "maya", "employee");

  await expect(changeRole(sam, maya.membershipId, "admin")).rejects.toThrow("Only an admin");
  await expect(changeRole(maya, sam.membershipId, "employee")).rejects.toThrow("Only an admin");
  await expect(invitePerson(maya, newEmail("friend"), "admin")).rejects.toThrow("Only an admin");
});

test("an admin can't change someone in another company", async () => {
  const admin = await makeCompany();
  const otherAdmin = await makeCompany();
  const maya = await addPerson(otherAdmin.organizationId, "maya", "employee");

  await expect(changeRole(admin, maya.membershipId, "admin")).rejects.toThrow("no longer on the list");
  await expect(turnAccessOff(admin, maya.membershipId)).rejects.toThrow("no longer on the list");
  expect((await getMembership(maya.membershipId)).role).toBe("employee");
});

test("admins can't change their own access", async () => {
  const admin = await makeCompany();
  await expect(changeRole(admin, admin.membershipId, "employee")).rejects.toThrow("your own access");
  await expect(turnAccessOff(admin, admin.membershipId)).rejects.toThrow("your own access");
});

test("two admins removing each other at the same moment leaves one admin", async () => {
  const first = await makeCompany();
  const second = await addPerson(first.organizationId, "second", "admin");

  const results = await Promise.allSettled([
    changeRole(first, second.membershipId, "employee"),
    changeRole(second, first.membershipId, "employee"),
  ]);
  const worked = results.filter((result) => result.status === "fulfilled");
  expect(worked).toHaveLength(1);

  const admins = await db
    .select()
    .from(schema.memberships)
    .where(
      and(eq(schema.memberships.organizationId, first.organizationId), eq(schema.memberships.role, "admin")),
    );
  expect(admins).toHaveLength(1);
});

test("every change is saved in the activity log, which can't be edited or deleted", async () => {
  const admin = await makeCompany();
  const maya = await addPerson(admin.organizationId, "maya", "employee");
  await changeRole(admin, maya.membershipId, "it_staff");

  const table = schema.auditEvents;
  const events = await db.select().from(table).where(eq(table.organizationId, admin.organizationId));
  expect(events).toHaveLength(1);
  expect(events[0].summary).toBe("Changed maya from Employee to IT staff");

  const blocked = { cause: expect.objectContaining({ message: "audit_events is append-only" }) };
  await expect(db.update(table).set({ summary: "x" }).where(eq(table.id, events[0].id))).rejects.toMatchObject(blocked);
  await expect(db.delete(table).where(eq(table.id, events[0].id))).rejects.toMatchObject(blocked);
  await expect(db.execute("TRUNCATE audit_events")).rejects.toMatchObject(blocked);
});

test("a new company starts with one invited admin", async () => {
  const email = newEmail("owner");
  await createCompany("New Company", email);
  expect(await canGetSignInLink(email)).toBe(true);
  await expect(createCompany("Second", email)).rejects.toThrow("already has an account");
});

test("the site owner's first sign-in creates their company, once", async () => {
  const email = newEmail("site-owner");
  vi.stubEnv("OWNER_EMAIL", ` ${email.toUpperCase()} `); // spaces and capitals don't matter
  vi.stubEnv("COMPANY_NAME", "Owner Company");

  await setUpOwnerCompany(email);
  await setUpOwnerCompany(email);
  const companies = await db
    .select({ name: schema.organizations.name, role: schema.memberships.role, userId: schema.users.id })
    .from(schema.users)
    .innerJoin(schema.memberships, eq(schema.memberships.userId, schema.users.id))
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.memberships.organizationId))
    .where(eq(schema.users.email, email));
  expect(companies).toHaveLength(1);
  expect(companies[0]).toMatchObject({ name: "Owner Company", role: "admin" });
  expect(await canGetSignInLink(email)).toBe(true);

  // An invite that ran out is started again, but access that is off stays off.
  const mine = eq(schema.memberships.userId, companies[0].userId);
  await db.update(schema.memberships).set({ invitedAt: new Date(0) }).where(mine);
  expect(await canGetSignInLink(email)).toBe(false);
  await setUpOwnerCompany(email);
  expect(await canGetSignInLink(email)).toBe(true);
  await db.update(schema.memberships).set({ status: "off" }).where(mine);
  await setUpOwnerCompany(email);
  expect(await canGetSignInLink(email)).toBe(false);
});

test("nobody except the site owner can create a company by signing in", async () => {
  const stranger = newEmail("stranger");
  vi.stubEnv("OWNER_EMAIL", "");
  await setUpOwnerCompany(stranger);
  await setUpOwnerCompany("");
  vi.stubEnv("OWNER_EMAIL", newEmail("site-owner"));
  await setUpOwnerCompany(stranger);
  expect(await canGetSignInLink(stranger)).toBe(false);
});
