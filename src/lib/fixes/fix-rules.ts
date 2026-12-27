// The rule for each kind of fix, chosen by an admin on Admin panel > Fix rules.

import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { addToLog } from "@/lib/activity-log";
import type { Admin } from "@/lib/people";
import { FIX_KINDS, FIX_LABELS, FIX_MODE_LABELS, type FixKind, type FixMode, getAllowedModes } from "./fix-options";

const { fixRules } = schema;

// Returns the rule for one kind of fix.
export async function getFixMode(organizationId: string, kind: FixKind): Promise<FixMode> {
  const rows = await db
    .select({ mode: fixRules.mode })
    .from(fixRules)
    .where(and(eq(fixRules.organizationId, organizationId), eq(fixRules.kind, kind)));

  const allowedModes = getAllowedModes(kind);
  // Check the saved rule again, so that a wrong row in the database can never
  // make a risky fix run by itself.
  if (rows.length > 0 && allowedModes.includes(rows[0].mode)) {
    return rows[0].mode;
  }
  return allowedModes[0];
}

// The rules of all fixes, for the page.
export async function getAllFixModes(organizationId: string) {
  const rules: { kind: FixKind; mode: FixMode }[] = [];
  for (const kind of FIX_KINDS) {
    rules.push({ kind: kind, mode: await getFixMode(organizationId, kind) });
  }
  return rules;
}

// Saves a new rule. Returns false if this choice isn't allowed for this fix.
export async function changeFixMode(admin: Admin, kind: FixKind, mode: FixMode): Promise<boolean> {
  if (!getAllowedModes(kind).includes(mode)) {
    return false;
  }
  await db.transaction(async (tx) => {
    await tx
      .insert(fixRules)
      .values({ organizationId: admin.organizationId, kind: kind, mode: mode })
      .onConflictDoUpdate({ target: [fixRules.organizationId, fixRules.kind], set: { mode: mode } });
    await addToLog(tx, {
      organizationId: admin.organizationId,
      actorId: admin.userId,
      actorName: admin.name,
      action: "fix_rule.changed",
      summary: `Changed the rule "${FIX_LABELS[kind].name}" to "${FIX_MODE_LABELS[mode]}"`,
    });
  });
  return true;
}
