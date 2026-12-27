// What the AI costs, and the monthly limit. Money is counted in millionths of a
// US dollar ("micros"), because one answer costs less than a cent.

import { and, eq, sql } from "drizzle-orm";
import { type Database, db, schema } from "@/db";
import { addToLog } from "./activity-log";
import type { Admin } from "./people";

const { aiSpending, organizations } = schema;

export const MICROS_PER_DOLLAR = 1_000_000;
export const MAX_LIMIT_DOLLARS = 1000;

// All demo visitors together share this limit. Each of them can play the admin and
// raise the limit of their own sample company, but not this one.
const DEMO_LIMIT_DOLLARS = 3;
const DEMO_PAYER = "demo";

// For example "2026-12". The month changes at midnight UTC.
export function getMonth(date: Date): string {
  return date.toISOString().slice(0, 7);
}

async function getSpent(payer: string): Promise<number> {
  const rows = await db
    .select({ costMicros: aiSpending.costMicros })
    .from(aiSpending)
    .where(and(eq(aiSpending.payer, payer), eq(aiSpending.month, getMonth(new Date()))));
  return rows.length > 0 ? rows[0].costMicros : 0;
}

async function getCompany(organizationId: string) {
  const rows = await db
    .select({ isDemo: organizations.isDemo, limitDollars: organizations.aiLimitDollars })
    .from(organizations)
    .where(eq(organizations.id, organizationId));
  return rows[0];
}

// The cost of this month and the limit, for the Spending page.
export async function getSpending(organizationId: string) {
  const company = await getCompany(organizationId);
  return { spentMicros: await getSpent(organizationId), limitDollars: company.limitDollars };
}

// The agent checks this before it uses AI. An answer that has already started is
// finished, so the total can end a cent or so above the limit.
export async function isUnderSpendingLimit(organizationId: string): Promise<boolean> {
  const company = await getCompany(organizationId);
  if (company.isDemo && (await getSpent(DEMO_PAYER)) >= DEMO_LIMIT_DOLLARS * MICROS_PER_DOLLAR) {
    return false;
  }
  return (await getSpent(organizationId)) < company.limitDollars * MICROS_PER_DOLLAR;
}

// Adds to the total of one payer. Doing the sum inside the database keeps it right
// when two answers finish at the same time.
export async function addToTotal(database: Database, payer: string, month: string, costMicros: number) {
  await database
    .insert(aiSpending)
    .values({ payer: payer, month: month, costMicros: costMicros })
    .onConflictDoUpdate({
      target: [aiSpending.payer, aiSpending.month],
      set: { costMicros: sql`${aiSpending.costMicros} + excluded.cost_micros` },
    });
}

// Called after every answer from Claude.
export async function addSpending(organizationId: string, costMicros: number) {
  const month = getMonth(new Date());
  await addToTotal(db, organizationId, month, costMicros);
  const company = await getCompany(organizationId);
  if (company.isDemo) {
    await addToTotal(db, DEMO_PAYER, month, costMicros);
  }
}

export async function changeLimit(admin: Admin, limitDollars: number) {
  await db.transaction(async (tx) => {
    await tx
      .update(organizations)
      .set({ aiLimitDollars: limitDollars })
      .where(eq(organizations.id, admin.organizationId));
    await addToLog(tx, {
      organizationId: admin.organizationId,
      actorId: admin.userId,
      actorName: admin.name,
      action: "spending.limit_changed",
      summary: `Changed the monthly AI limit to $${limitDollars}`,
    });
  });
}
