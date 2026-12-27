// Finds out who is signed in, and protects pages that need a role.

import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { getActivePerson } from "./people";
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

// Returns the signed-in person, or null.
// cache() means one page load asks the database only once.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session ? getActivePerson(session.user.id) : null;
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
