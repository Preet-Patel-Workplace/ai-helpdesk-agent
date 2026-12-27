// Everything about the people in a company: listing them, inviting them,
// changing their role, and turning their access on or off.

import { and, asc, eq, gt, or } from "drizzle-orm";
import { type Database, db, schema } from "@/db";
import { addToLog } from "./activity-log";
import { getDemoInviteEmail, getDisplayEmail } from "./demo-email";
import { type Role, ROLE_LABELS } from "./roles";

const { accessKeys, memberships, organizations, sessions, users } = schema;

const INVITE_DAYS = 7;

// A mistake the person can fix. Its message is shown on the page.
export class PeopleError extends Error {}

// The admin who is making the change.
export type Admin = {
  userId: string;
  name: string;
  organizationId: string;
};

// An invite sent before this date has run out.
function getOldestValidInvite(): Date {
  return new Date(Date.now() - INVITE_DAYS * 24 * 60 * 60 * 1000);
}

// The people who may sign in: active people, and people with a valid invite.
function canSignIn() {
  return or(
    eq(memberships.status, "active"),
    and(eq(memberships.status, "invited"), gt(memberships.invitedAt, getOldestValidInvite())),
  );
}

// ---------- Reading ----------

// Returns a person whose access is on, or null. Everything the app allows depends on
// this, so it is read from the database for every request. A change by an admin
// then works right away.
export async function getActivePerson(userId: string) {
  const rows = await db
    .select({
      userId: users.id,
      name: users.name,
      role: memberships.role,
      department: memberships.department,
      organizationId: organizations.id,
      organizationName: organizations.name,
      isDemo: organizations.isDemo,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(and(eq(memberships.userId, userId), eq(memberships.status, "active")));
  return rows[0] ?? null;
}

export async function getPeople(organizationId: string) {
  const people = await db
    .select({
      membershipId: memberships.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      role: memberships.role,
      status: memberships.status,
      invitedAt: memberships.invitedAt,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.organizationId, organizationId))
    .orderBy(asc(memberships.invitedAt), asc(users.email));

  return people.map((person) => ({
    ...person,
    inviteExpired: person.status === "invited" && person.invitedAt < getOldestValidInvite(),
  }));
}

// Finds one person in the admin's own company. The company check is important:
// without it, an admin could change people in another company.
async function findPerson(tx: Database, admin: Admin, membershipId: string) {
  const rows = await tx
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: memberships.role,
      status: memberships.status,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.id, membershipId), eq(memberships.organizationId, admin.organizationId)));

  if (rows.length === 0) {
    throw new PeopleError("That person is no longer on the list.");
  }
  const person = rows[0];
  if (person.userId === admin.userId) {
    throw new PeopleError("You can't change your own access.");
  }
  // People who haven't joined yet have no name, so use their email.
  const email = getDisplayEmail(person.email);
  return { ...person, email: email, displayName: person.name || email };
}

// Checks again, inside the transaction, that this person is still an admin.
async function checkIsAdmin(tx: Database, admin: Admin) {
  // Lock the company row, so changes in one company happen one after another.
  // Without this, two admins could remove each other at the same moment and
  // leave the company with no admin.
  await tx
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, admin.organizationId))
    .for("update");

  const rows = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, admin.userId),
        eq(memberships.organizationId, admin.organizationId),
        eq(memberships.role, "admin"),
        eq(memberships.status, "active"),
      ),
    );
  if (rows.length === 0) {
    throw new PeopleError("Only an admin can change people.");
  }
}

// ---------- Changes an admin can make ----------
// Each one runs in a transaction: if any step fails, nothing is saved.

export async function invitePerson(admin: Admin, email: string, role: Role) {
  await db.transaction(async (tx) => {
    await checkIsAdmin(tx, admin);

    // In a demo the address is saved with the company id in it. An invite in one
    // demo then never blocks the address in another demo or in a real company.
    const companies = await tx
      .select({ isDemo: organizations.isDemo })
      .from(organizations)
      .where(eq(organizations.id, admin.organizationId));
    const savedEmail = companies[0].isDemo ? getDemoInviteEmail(email, admin.organizationId) : email;

    const existing = await tx
      .select({ organizationId: memberships.organizationId })
      .from(users)
      .leftJoin(memberships, eq(memberships.userId, users.id))
      .where(eq(users.email, savedEmail));
    if (existing.length > 0) {
      if (existing[0].organizationId === admin.organizationId) {
        throw new PeopleError("That person is already on the list.");
      }
      // Don't say that the address is used by another company.
      throw new PeopleError("That email address can't be invited.");
    }

    // The name stays empty until the person joins and types it.
    const newUsers = await tx.insert(users).values({ email: savedEmail, name: "" }).returning();
    await tx.insert(memberships).values({
      organizationId: admin.organizationId,
      userId: newUsers[0].id,
      role: role,
      status: "invited",
    });
    await addToLog(tx, {
      organizationId: admin.organizationId,
      actorId: admin.userId,
      actorName: admin.name,
      action: "person.invited",
      summary: `Invited ${email} as ${ROLE_LABELS[role]}`,
    });
  });
}

export async function cancelInvite(admin: Admin, membershipId: string) {
  await db.transaction(async (tx) => {
    await checkIsAdmin(tx, admin);
    const person = await findPerson(tx, admin, membershipId);
    if (person.status !== "invited") {
      throw new PeopleError("That person has already joined.");
    }

    // Deleting the user also deletes the membership (see "cascade" in schema.ts).
    await tx.delete(users).where(eq(users.id, person.userId));
    await addToLog(tx, {
      organizationId: admin.organizationId,
      actorId: admin.userId,
      actorName: admin.name,
      action: "person.invite_cancelled",
      summary: `Cancelled the invite for ${person.email}`,
    });
  });
}

export async function changeRole(admin: Admin, membershipId: string, newRole: Role) {
  await db.transaction(async (tx) => {
    await checkIsAdmin(tx, admin);
    const person = await findPerson(tx, admin, membershipId);
    if (person.role === newRole) {
      return;
    }

    await tx.update(memberships).set({ role: newRole }).where(eq(memberships.id, membershipId));
    await addToLog(tx, {
      organizationId: admin.organizationId,
      actorId: admin.userId,
      actorName: admin.name,
      action: "person.role_changed",
      summary: `Changed ${person.displayName} from ${ROLE_LABELS[person.role]} to ${ROLE_LABELS[newRole]}`,
    });
  });
}

export async function turnAccessOff(admin: Admin, membershipId: string) {
  await db.transaction(async (tx) => {
    await checkIsAdmin(tx, admin);
    const person = await findPerson(tx, admin, membershipId);
    if (person.status !== "active") {
      throw new PeopleError("That person's access is not on.");
    }

    await tx.update(memberships).set({ status: "off" }).where(eq(memberships.id, membershipId));
    // Deleting the sessions signs the person out on every device right away.
    await tx.delete(sessions).where(eq(sessions.userId, person.userId));
    // Their AI apps are cut off too, also if access is turned on again later.
    await tx.delete(accessKeys).where(eq(accessKeys.userId, person.userId));
    await addToLog(tx, {
      organizationId: admin.organizationId,
      actorId: admin.userId,
      actorName: admin.name,
      action: "person.turned_off",
      summary: `Turned off access for ${person.displayName}`,
    });
  });
}

export async function turnAccessOn(admin: Admin, membershipId: string) {
  await db.transaction(async (tx) => {
    await checkIsAdmin(tx, admin);
    const person = await findPerson(tx, admin, membershipId);
    if (person.status !== "off") {
      throw new PeopleError("That person's access is not off.");
    }

    await tx.update(memberships).set({ status: "active" }).where(eq(memberships.id, membershipId));
    await addToLog(tx, {
      organizationId: admin.organizationId,
      actorId: admin.userId,
      actorName: admin.name,
      action: "person.turned_on",
      summary: `Turned on access for ${person.displayName}`,
    });
  });
}

// ---------- Signing in ----------

// Should we email a sign-in link to this address? Sample people from the demo
// are left out, because their addresses are not real.
export async function canGetSignInLink(email: string): Promise<boolean> {
  const rows = await db
    .select({ id: memberships.id })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(and(eq(users.email, email), eq(organizations.isDemo, false), canSignIn()));
  return rows.length > 0;
}

// The last check before a session starts. Returns false if the person's access
// is off or their invite has run out. The first sign-in accepts the invite.
export async function allowSignIn(userId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({
        organizationId: memberships.organizationId,
        status: memberships.status,
        email: users.email,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.userId, userId), canSignIn()))
      .for("update", { of: memberships });
    if (rows.length === 0) {
      return false;
    }

    const person = rows[0];
    if (person.status === "invited") {
      await tx.update(memberships).set({ status: "active" }).where(eq(memberships.userId, userId));
      await addToLog(tx, {
        organizationId: person.organizationId,
        actorId: userId,
        actorName: person.email,
        action: "person.joined",
        summary: "Accepted the invite and joined",
      });
    }
    return true;
  });
}

// ---------- New company ----------

// Used by setUpOwnerCompany below and by scripts/create-company.ts. The first
// admin joins by email link, like everyone else.
export async function createCompany(companyName: string, adminEmail: string) {
  await db.transaction(async (tx) => {
    const existing = await tx.select().from(users).where(eq(users.email, adminEmail));
    if (existing.length > 0) {
      throw new PeopleError("That email address already has an account.");
    }

    const newCompanies = await tx.insert(organizations).values({ name: companyName }).returning();
    const newUsers = await tx.insert(users).values({ email: adminEmail, name: "" }).returning();
    await tx.insert(memberships).values({
      organizationId: newCompanies[0].id,
      userId: newUsers[0].id,
      role: "admin",
      status: "invited",
    });
    await addToLog(tx, {
      organizationId: newCompanies[0].id,
      actorId: null,
      actorName: "Setup",
      action: "company.created",
      summary: `Created ${companyName} and invited ${adminEmail} as Admin`,
    });
  });
}

// Creates the site owner's own company the first time the owner asks for a
// sign-in link. The owner is the address in the OWNER_EMAIL setting, so only
// someone who can change the site's settings can choose it. The owner still has
// to open the link in the email, which proves that the address is theirs.
export async function setUpOwnerCompany(email: string) {
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || email !== ownerEmail) {
    return;
  }

  const existing = await db
    .select({ membershipId: memberships.id, role: memberships.role, status: memberships.status })
    .from(users)
    .leftJoin(memberships, eq(memberships.userId, users.id))
    .where(eq(users.email, ownerEmail));

  if (existing.length === 0) {
    const companyName = process.env.COMPANY_NAME?.trim() || "My company";
    await createCompany(companyName, ownerEmail);
    return;
  }

  // The owner didn't use the first link in time, so start the 7 days again.
  // Without this, nobody could ever open the company.
  const owner = existing[0];
  if (owner.membershipId && owner.role === "admin" && owner.status === "invited") {
    await db.update(memberships).set({ invitedAt: new Date() }).where(eq(memberships.id, owner.membershipId));
  }
}
