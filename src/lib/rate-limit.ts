// Stops someone from pressing a button hundreds of times, for example to send
// a lot of emails. Each key has a counter in the database.

import { sql } from "drizzle-orm";
import { db, schema } from "@/db";

// Counts one try. Returns true if the person is still under the limit.
export async function isUnderLimit(key: string, maxTries: number, minutes: number): Promise<boolean> {
  const now = new Date();
  const resetsAt = new Date(now.getTime() + minutes * 60 * 1000);
  const table = schema.rateLimits;

  // Insert the counter, or add 1 if it is already there. Doing both in one
  // query keeps the count right when two requests arrive at the same time.
  const rows = await db
    .insert(table)
    .values({ key: key, count: 1, resetsAt: resetsAt })
    .onConflictDoUpdate({
      target: table.key,
      set: {
        // If the time is over, start again from 1.
        count: sql`CASE WHEN ${table.resetsAt} < now() THEN 1 ELSE ${table.count} + 1 END`,
        resetsAt: sql`CASE WHEN ${table.resetsAt} < now() THEN excluded.resets_at ELSE ${table.resetsAt} END`,
      },
    })
    .returning({ count: table.count });

  return rows[0].count <= maxTries;
}

// Finds the visitor's IP address. The hosting service puts it in these headers.
export function getIpAddress(headers: Headers): string {
  const realIp = headers.get("x-real-ip");
  if (realIp) {
    return realIp;
  }
  // The last address in this list was added by our own server, so a visitor
  // can't fake it.
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const addresses = forwardedFor.split(",");
    return addresses[addresses.length - 1].trim();
  }
  return "unknown";
}
