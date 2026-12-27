// Access keys. An AI app sends its key with every request, and that tells us which
// person it acts for. A key can never do more than that person.

import { and, asc, eq, gt } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { db, schema } from "@/db";
import { addToLog } from "./activity-log";
import { getActivePerson } from "./people";

const { accessKeys, users } = schema;

export const KEY_DAYS = 90;
export const MAX_KEYS = 5;
const KEY_START = "helpdesk_"; // makes a lost key easy to recognise

// A mistake the person can fix. Its message is shown on the page.
export class KeyError extends Error {}

type Owner = { userId: string; name: string; organizationId: string };

// A key has 32 random bytes, so nobody can guess it. That is why one round of
// SHA-256 is enough here. A password would need a slower method.
function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

// ---------- For the "AI apps" page ----------

export async function getKeys(userId: string) {
  return db
    .select({
      id: accessKeys.id,
      name: accessKeys.name,
      expiresAt: accessKeys.expiresAt,
      lastUsedAt: accessKeys.lastUsedAt,
    })
    .from(accessKeys)
    .where(eq(accessKeys.userId, userId))
    .orderBy(asc(accessKeys.createdAt));
}

// Returns the new key. This is the only moment when it can be read.
export async function createKey(owner: Owner, name: string): Promise<string> {
  const key = KEY_START + randomBytes(32).toString("base64url");

  await db.transaction(async (tx) => {
    // Lock the person's row, so two clicks at the same moment are counted one by one.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, owner.userId)).for("update");
    const existing = await tx.select().from(accessKeys).where(eq(accessKeys.userId, owner.userId));
    if (existing.length >= MAX_KEYS) {
      throw new KeyError(`You can have ${MAX_KEYS} keys. Remove one that you don't use anymore.`);
    }
    await tx.insert(accessKeys).values({
      userId: owner.userId,
      name: name,
      keyHash: hashKey(key),
      expiresAt: new Date(Date.now() + KEY_DAYS * 24 * 60 * 60 * 1000),
    });
    await addToLog(tx, {
      organizationId: owner.organizationId,
      actorId: owner.userId,
      actorName: owner.name,
      action: "key.created",
      summary: `Created an access key for the AI app "${name}"`,
    });
  });
  return key;
}

// People can only remove their own keys. For another key, nothing happens.
export async function removeKey(owner: Owner, keyId: string) {
  await db.transaction(async (tx) => {
    const removed = await tx
      .delete(accessKeys)
      .where(and(eq(accessKeys.id, keyId), eq(accessKeys.userId, owner.userId)))
      .returning();
    if (removed.length === 0) {
      return;
    }
    await addToLog(tx, {
      organizationId: owner.organizationId,
      actorId: owner.userId,
      actorName: owner.name,
      action: "key.removed",
      summary: `Removed the access key of the AI app "${removed[0].name}"`,
    });
  });
}

// ---------- For requests from AI apps ----------

export type Caller = NonNullable<Awaited<ReturnType<typeof getActivePerson>>> & {
  appName: string;
};

// Finds the person behind the header "Authorization: Bearer helpdesk_...". Returns
// null if the key is wrong, removed or expired, or if the person's access is off.
export async function findCaller(authorization: string | null): Promise<Caller | null> {
  const match = /^Bearer +(\S+)$/i.exec(authorization ?? "");
  if (!match || !match[1].startsWith(KEY_START)) {
    return null;
  }

  // Find the key and save that it was used, in one query.
  const keys = await db
    .update(accessKeys)
    .set({ lastUsedAt: new Date() })
    .where(and(eq(accessKeys.keyHash, hashKey(match[1])), gt(accessKeys.expiresAt, new Date())))
    .returning();
  if (keys.length === 0) {
    return null;
  }
  const person = await getActivePerson(keys[0].userId);
  return person && { ...person, appName: keys[0].name };
}
