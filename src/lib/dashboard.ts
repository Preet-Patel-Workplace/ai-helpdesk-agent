// Counts the numbers on the dashboard. getDashboard reads the tickets from the
// database, and the other functions do the maths with simple loops.

import { and, desc, eq, gte, isNotNull, notInArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { closeOldRequests } from "./fixes/requests";
import { type Category, CLOSED_STATUSES, type Status } from "./ticket-options";

const { agentSteps, fixRequests, tickets, users } = schema;

export const WEEKS = 8;
const LATEST_TICKETS = 5;
const COMMON_ISSUES = 5;
const ONE_DAY = 24 * 60 * 60 * 1000; // in milliseconds

// The part of a ticket that the counting needs.
export type TicketFacts = {
  id: string;
  status: Status;
  category: Category;
  createdAt: Date;
  updatedAt: Date;
  solvedAt: Date | null;
  handedOverAt: Date | null;
};

export type Week = {
  start: string; // the Monday, for example "Dec 21"
  byAgent: number;
  byStaff: number;
};

// ---------- Dates ----------

// The Monday of this week at midnight UTC. getUTCDay() gives 0 for Sunday, and
// the "+ 6) % 7" turns that into the number of days since Monday.
export function getMonday(date: Date): Date {
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return new Date(midnight - daysSinceMonday * ONE_DAY);
}

export function getPeriodStart(now: Date): Date {
  return new Date(getMonday(now).getTime() - (WEEKS - 1) * 7 * ONE_DAY);
}

// ---------- Counting ----------

export function isClosed(ticket: TicketFacts): boolean {
  return CLOSED_STATUSES.includes(ticket.status);
}

// A ticket that the agent fixed has no solvedAt until someone presses "It's solved".
// Its last change is then the moment of the fix.
function getClosedAt(ticket: TicketFacts): Date {
  return ticket.solvedAt ?? ticket.updatedAt;
}

// The middle value. One ticket that took a week doesn't change it, but it would
// change an average a lot.
export function getMedian(numbers: number[]): number | null {
  if (numbers.length === 0) {
    return null;
  }
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// decidedTicketIds has the tickets where IT staff approved or rejected a fix. A
// person helped there, so they don't count as solved by the agent alone.
export function countTickets(allTickets: TicketFacts[], decidedTicketIds: Set<string>, now: Date) {
  const periodStart = getPeriodStart(now);

  const weeks: Week[] = [];
  for (let i = 0; i < WEEKS; i++) {
    const monday = new Date(periodStart.getTime() + i * 7 * ONE_DAY);
    const label = monday.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    weeks.push({ start: label, byAgent: 0, byStaff: 0 });
  }

  let openCount = 0;
  let waitingCount = 0;
  let byAgent = 0;
  let closedCount = 0;
  const minutesToClose: number[] = [];
  const categoryCounts = new Map<Category, number>();

  for (const ticket of allTickets) {
    if (ticket.createdAt >= periodStart) {
      categoryCounts.set(ticket.category, (categoryCounts.get(ticket.category) ?? 0) + 1);
    }
    if (!isClosed(ticket)) {
      openCount++;
      if (ticket.status === "waiting_approval") {
        waitingCount++;
      }
      continue;
    }

    const closedAt = getClosedAt(ticket);
    if (closedAt < periodStart) {
      continue; // closed too long ago
    }
    const weekNumber = Math.floor((closedAt.getTime() - periodStart.getTime()) / (7 * ONE_DAY));
    const week = weeks[Math.min(weekNumber, WEEKS - 1)];
    closedCount++;
    minutesToClose.push((closedAt.getTime() - ticket.createdAt.getTime()) / 60_000);
    if (ticket.handedOverAt === null && !decidedTicketIds.has(ticket.id)) {
      byAgent++;
      week.byAgent++;
    } else {
      week.byStaff++;
    }
  }

  const commonIssues = [...categoryCounts]
    .map(([category, count]) => ({ category: category, count: count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, COMMON_ISSUES);

  return {
    weeks: weeks,
    openCount: openCount,
    waitingCount: waitingCount,
    byAgent: byAgent,
    closedCount: closedCount,
    medianMinutes: getMedian(minutesToClose),
    commonIssues: commonIssues,
  };
}

// ---------- Reading from the database ----------

export async function getDashboard(organizationId: string) {
  await closeOldRequests(organizationId);
  const now = new Date();
  const periodStart = getPeriodStart(now);
  const isOurs = eq(tickets.organizationId, organizationId);

  const rows = await db
    .select({
      id: tickets.id,
      status: tickets.status,
      category: tickets.category,
      createdAt: tickets.createdAt,
      updatedAt: tickets.updatedAt,
      solvedAt: tickets.solvedAt,
      handedOverAt: tickets.handedOverAt,
    })
    .from(tickets)
    // Every open ticket, and the ones that changed in the last weeks.
    .where(and(isOurs, or(gte(tickets.updatedAt, periodStart), notInArray(tickets.status, CLOSED_STATUSES))));

  const decided = await db
    .select({ ticketId: fixRequests.ticketId })
    .from(fixRequests)
    .where(and(eq(fixRequests.organizationId, organizationId), isNotNull(fixRequests.decidedByName)));

  // What the AI cost for the tickets of this period.
  const costs = await db
    .select({ total: sql<number>`coalesce(sum(${agentSteps.costMicros}), 0)`.mapWith(Number) })
    .from(agentSteps)
    .innerJoin(tickets, eq(tickets.id, agentSteps.ticketId))
    .where(and(isOurs, gte(tickets.createdAt, periodStart)));
  const newTicketCount = rows.filter((ticket) => ticket.createdAt >= periodStart).length;

  const latest = await db
    .select({ ticket: tickets, employeeName: users.name })
    .from(tickets)
    .innerJoin(users, eq(users.id, tickets.employeeId))
    .where(isOurs)
    .orderBy(desc(tickets.createdAt), desc(tickets.number))
    .limit(LATEST_TICKETS);

  return {
    ...countTickets(rows, new Set(decided.map((row) => row.ticketId)), now),
    costPerTicket: newTicketCount > 0 ? costs[0].total / newTicketCount : null,
    latestTickets: latest.map((row) => ({ ...row.ticket, employeeName: row.employeeName })),
  };
}
