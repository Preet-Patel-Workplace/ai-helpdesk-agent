// The demo. Every visitor gets their own copy of a made-up company, so nobody
// sees or breaks what another visitor is doing. Copies are deleted after a day.

import { and, eq, inArray, like, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { addToLog } from "./activity-log";
import type { Role } from "./roles";
import { addSampleApproval, addSampleDirectory } from "./sample-directory";
import { addSampleGuides, addSampleTicket } from "./sample-data";
import { addSampleHistory } from "./sample-history";

const { aiSpending, memberships, organizations, users } = schema;

const SAMPLE_PEOPLE: { emailName: string; name: string; role: Role; department: string }[] = [
  { emailName: "alex", name: "Alex Morgan", role: "admin", department: "IT" },
  { emailName: "sam", name: "Sam Rivera", role: "it_staff", department: "IT" },
  { emailName: "maya", name: "Maya Okafor", role: "employee", department: "Finance" },
  { emailName: "tomas", name: "Tomas Ruiz", role: "employee", department: "Sales" },
];

// Which sample person the visitor becomes for each demo button.
const DEMO_PERSON: Record<Role, string> = {
  admin: "alex",
  it_staff: "sam",
  employee: "maya",
};

// Creates a sample company and returns its id.
export async function createDemoCompany(): Promise<string> {
  await deleteOldDemos();

  return db.transaction(async (tx) => {
    const companies = await tx.insert(organizations).values({ name: "Sample Co", isDemo: true }).returning();
    const organizationId = companies[0].id;

    await addSampleGuides(tx, organizationId);

    const userIds: Record<string, string> = {}; // for example userIds.maya
    for (const person of SAMPLE_PEOPLE) {
      // Two users can't share an email, so the company id is part of the address.
      const newUsers = await tx
        .insert(users)
        .values({ name: person.name, email: `${person.emailName}@${organizationId}.example`, emailVerified: true })
        .returning();
      userIds[person.emailName] = newUsers[0].id;
      await tx.insert(memberships).values({
        organizationId: organizationId,
        userId: newUsers[0].id,
        role: person.role,
        department: person.department,
        status: "active",
      });
      // One ticket is already waiting, so the queue isn't empty for IT staff.
      if (person.emailName === "tomas") {
        await addSampleTicket(tx, organizationId, newUsers[0].id, person.name);
      }
    }

    // The accounts, groups and printers for the fixes, and one request that is
    // already waiting on the Approvals page.
    const vpnGroupId = await addSampleDirectory(tx, organizationId, userIds);
    await addSampleApproval(tx, organizationId, userIds.tomas, "Tomas Ruiz", vpnGroupId);

    // Finished tickets from the last weeks, so the dashboard has numbers to show.
    await addSampleHistory(tx, organizationId, [
      { userId: userIds.maya, name: "Maya Okafor" },
      { userId: userIds.tomas, name: "Tomas Ruiz" },
      { userId: userIds.sam, name: "Sam Rivera" },
    ]);

    await addToLog(tx, {
      organizationId: organizationId,
      actorId: null,
      actorName: "Setup",
      action: "company.created",
      summary: "Created the sample company",
    });
    return organizationId;
  });
}

// Finds the user id of the sample person for a role.
export async function findDemoUserId(organizationId: string, role: Role): Promise<string | null> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(
      and(
        eq(organizations.id, organizationId),
        eq(organizations.isDemo, true), // never sign anyone in to a real company this way
        like(users.email, DEMO_PERSON[role] + "@%"),
      ),
    );
  if (rows.length === 0) {
    return null;
  }
  return rows[0].id;
}

// Demo addresses contain a long company id. Show a short address instead.
export function getDisplayEmail(email: string): string {
  return email.replace(/@[0-9a-f-]{36}\.example$/, "@sampleco.example");
}

async function deleteOldDemos() {
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  await db.transaction(async (tx) => {
    const oldCompanies = await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(and(eq(organizations.isDemo, true), lt(organizations.createdAt, oneDayAgo)))
      .limit(50)
      // If another visitor's request is already deleting these, skip them.
      .for("update", { skipLocked: true });
    if (oldCompanies.length === 0) {
      return;
    }
    const companyIds = oldCompanies.map((company) => company.id);

    const oldMembers = await tx
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(inArray(memberships.organizationId, companyIds));
    const userIds = oldMembers.map((member) => member.userId);

    await tx.delete(aiSpending).where(inArray(aiSpending.payer, companyIds));
    await tx.delete(users).where(inArray(users.id, userIds));
    await tx.delete(organizations).where(inArray(organizations.id, companyIds));
  });
}
