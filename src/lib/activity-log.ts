// Saves a line in the activity log every time something important changes.

import { type Database, schema } from "@/db";

type LogEntry = {
  organizationId: string;
  actorId: string | null; // null when the app itself did it, not a person
  actorName: string;
  action: string;
  summary: string;
};

// "database" can be a transaction. Then the change and its log line are saved
// together, or not at all.
export async function addToLog(database: Database, entry: LogEntry) {
  await database.insert(schema.auditEvents).values(entry);
}
