import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Admin } from "@/lib/people";
import type { Role } from "@/lib/roles";

// Every test makes its own company with new addresses, so tests can't affect
// each other.
export function newEmail(name: string): string {
  return `${name}-${crypto.randomUUID()}@test.example`;
}

export async function addPerson(organizationId: string, name: string, role: Role) {
  const users = await db.insert(schema.users).values({ name: name, email: newEmail(name) }).returning();
  const memberships = await db
    .insert(schema.memberships)
    .values({ organizationId: organizationId, userId: users[0].id, role: role, status: "active" })
    .returning();
  return { userId: users[0].id, name: name, organizationId: organizationId, membershipId: memberships[0].id };
}

export async function makeCompany(): Promise<Admin & { membershipId: string }> {
  const companies = await db.insert(schema.organizations).values({ name: "Test Company" }).returning();
  return addPerson(companies[0].id, "admin", "admin");
}

export async function getMembership(membershipId: string) {
  const rows = await db.select().from(schema.memberships).where(eq(schema.memberships.id, membershipId));
  return rows[0];
}
