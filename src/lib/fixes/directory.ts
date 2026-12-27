// The simulated company. This is the only file that changes accounts, groups and
// printers, so connecting a real system later means changing only this file.

import { and, asc, eq, ilike } from "drizzle-orm";
import { type Database, db, schema } from "@/db";

const { directoryAccounts, directoryGroupMembers, directoryGroups, memberships, printers, users } = schema;

export type Group = typeof directoryGroups.$inferSelect;
export type Printer = typeof printers.$inferSelect;
export type Account = Awaited<ReturnType<typeof selectAccounts>>[number];

// ---------- Reading ----------

// Accounts of people whose access is on. Pass a user id or a name to find someone.
async function selectAccounts(organizationId: string, search: { userId?: string; name?: string }) {
  const conditions = [eq(memberships.organizationId, organizationId), eq(memberships.status, "active")];
  if (search.userId !== undefined) {
    conditions.push(eq(users.id, search.userId));
  }
  if (search.name !== undefined) {
    // Capital letters don't matter. The replace makes % and _ normal characters,
    // because ilike would treat them as "any text".
    conditions.push(ilike(users.name, search.name.replace(/[\\%_]/g, "\\$&")));
  }
  return db
    .select({
      userId: users.id,
      name: users.name,
      role: memberships.role,
      site: directoryAccounts.site,
      isLocked: directoryAccounts.isLocked,
      wrongPasswords: directoryAccounts.wrongPasswords,
      hasWarningSigns: directoryAccounts.hasWarningSigns,
      phoneMessage: directoryAccounts.phoneMessage,
    })
    .from(directoryAccounts)
    .innerJoin(users, eq(users.id, directoryAccounts.userId))
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .where(and(...conditions));
}

// Returns null if the person has no account here. That is always the case in a
// company without simulated data, so no fix can run there.
export async function getAccount(organizationId: string, userId: string): Promise<Account | null> {
  const accounts = await selectAccounts(organizationId, { userId: userId });
  return accounts[0] ?? null;
}

// Returns null if nobody has this name, or if two people share it.
export async function findAccountByName(organizationId: string, name: string): Promise<Account | null> {
  const accounts = await selectAccounts(organizationId, { name: name });
  return accounts.length === 1 ? accounts[0] : null;
}

export async function getAccountNames(organizationId: string): Promise<string[]> {
  const accounts = await selectAccounts(organizationId, {});
  return accounts.map((account) => account.name);
}

export async function getGroups(organizationId: string): Promise<Group[]> {
  return db
    .select()
    .from(directoryGroups)
    .where(eq(directoryGroups.organizationId, organizationId))
    .orderBy(asc(directoryGroups.name));
}

export async function getPrinters(organizationId: string): Promise<Printer[]> {
  return db.select().from(printers).where(eq(printers.organizationId, organizationId)).orderBy(asc(printers.name));
}

export async function isInGroup(groupId: string, userId: string): Promise<boolean> {
  const rows = await db
    .select()
    .from(directoryGroupMembers)
    .where(and(eq(directoryGroupMembers.groupId, groupId), eq(directoryGroupMembers.userId, userId)));
  return rows.length > 0;
}

// ---------- The changes ----------
// "tx" is a transaction, so the change is saved together with its record.

export async function unlockAccount(tx: Database, userId: string) {
  await tx
    .update(directoryAccounts)
    .set({ isLocked: false, wrongPasswords: 0 })
    .where(eq(directoryAccounts.userId, userId));
}

export async function addToGroup(tx: Database, groupId: string, userId: string) {
  await tx.insert(directoryGroupMembers).values({ groupId: groupId, userId: userId }).onConflictDoNothing();
}

export async function clearPrintQueue(tx: Database, printerId: string) {
  await tx.update(printers).set({ stuckJobs: 0 }).where(eq(printers.id, printerId));
}

// The link goes to the phone that is on file, not to the ticket. So even someone
// who is using another person's screen can't read it there.
export async function sendResetLink(tx: Database, userId: string) {
  await unlockAccount(tx, userId); // a new password also ends a lock
  await sendPhoneMessage(tx, userId, "Choose a new password at sampleco.example/new-password (a sample link).");
}

export async function sendPhoneMessage(tx: Database, userId: string, text: string) {
  await tx.update(directoryAccounts).set({ phoneMessage: text }).where(eq(directoryAccounts.userId, userId));
}
