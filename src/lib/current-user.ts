// Finds out who is signed in, and protects pages that need a role.

import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, schema } from "@/db";
import { auth } from "./auth";
import { hasRole, type Role } from "./roles";

export type CurrentUser = {
  userId: string;
  name: string;
  role: Role;
  department: string | null;
  organizationId: string;
  organizationName: string;
  isDemo: boolean;
};

// Returns the signed-in person, or null. The role is read from the database on
// every request, so a change by an admin works right away.
// cache() means one page load asks the database only once.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return null;
  }

  const { memberships, organizations } = schema;
  const rows = await db
    .select({
      role: memberships.role,
      department: memberships.department,
      organizationId: organizations.id,
      organizationName: organizations.name,
      isDemo: organizations.isDemo,
    })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(and(eq(memberships.userId, session.user.id), eq(memberships.status, "active")));
  if (rows.length === 0) {
    return null;
  }

  return { userId: session.user.id, name: session.user.name, ...rows[0] };
});

// Call this at the top of every page and every action that needs a sign-in.
// Hiding a menu item is not enough, because anyone can type the address.
export async function requireRole(neededRole: Role): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }
  if (user.name === "") {
    redirect("/your-name"); // first visit after an invite
  }
  if (!hasRole(user.role, neededRole)) {
    redirect("/no-access");
  }
  return user;
}
