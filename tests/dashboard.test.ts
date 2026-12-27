import { and, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { db, schema } from "@/db";
import { countTickets, getDashboard, getMedian, getMonday, getPeriodStart, type TicketFacts } from "@/lib/dashboard";
import { createDemoCompany } from "@/lib/demo";
import { formatCost, formatDuration } from "@/lib/format";
import { addPerson, makeCompany } from "./helpers";

const NOW = new Date("2026-12-23T15:00:00Z"); // a Wednesday

// A ticket that the agent solved in ten minutes, one hour ago.
function makeTicket(changes: Partial<TicketFacts>): TicketFacts {
  return {
    id: crypto.randomUUID(),
    status: "solved",
    category: "email",
    createdAt: new Date("2026-12-23T13:50:00Z"),
    updatedAt: new Date("2026-12-23T14:00:00Z"),
    solvedAt: new Date("2026-12-23T14:00:00Z"),
    handedOverAt: null,
    ...changes,
  };
}

test("weeks start on Monday, also for a Sunday and over the new year", () => {
  expect(getMonday(NOW).toISOString()).toBe("2026-12-21T00:00:00.000Z");
  expect(getMonday(new Date("2026-12-27T23:59:00Z")).toISOString()).toBe("2026-12-21T00:00:00.000Z");
  expect(getMonday(new Date("2027-01-01T00:00:00Z")).toISOString()).toBe("2026-12-28T00:00:00.000Z");
  expect(getPeriodStart(NOW).toISOString()).toBe("2026-11-02T00:00:00.000Z");
});

test("tickets are counted for the agent, for IT staff, or as open", () => {
  const approved = makeTicket({ status: "fixed", solvedAt: null });
  const result = countTickets(
    [
      makeTicket({}),
      makeTicket({ status: "fixed", solvedAt: null }), // fixed by the agent alone
      approved, // fixed, but a person approved it
      makeTicket({ handedOverAt: NOW, category: "printer" }),
      makeTicket({ status: "answered", solvedAt: null }),
      makeTicket({ status: "waiting_approval", solvedAt: null }),
    ],
    new Set([approved.id]),
    NOW,
  );
  expect(result).toMatchObject({ byAgent: 2, closedCount: 4, openCount: 2, waitingCount: 1, medianMinutes: 10 });
  expect(result.weeks).toHaveLength(8);
  expect(result.weeks[7]).toEqual({ start: "Dec 21", byAgent: 2, byStaff: 2 });
  expect(result.commonIssues).toEqual([
    { category: "email", count: 5 },
    { category: "printer", count: 1 },
  ]);
});

test("tickets land in the right week, and old ones are left out", () => {
  const closeAt = (date: string) =>
    makeTicket({ createdAt: new Date("2026-10-01"), solvedAt: new Date(date), updatedAt: new Date(date) });
  const { weeks, closedCount, commonIssues } = countTickets(
    [closeAt("2026-11-01T23:59:59Z"), closeAt("2026-11-02T00:00:00Z"), closeAt("2026-12-20T23:59:59Z")],
    new Set(),
    NOW,
  );
  expect(closedCount).toBe(2);
  expect(weeks.map((week) => week.byAgent)).toEqual([1, 0, 0, 0, 0, 0, 1, 0]);
  expect(commonIssues).toEqual([]); // all were opened before these eight weeks
});

test("the median is the middle value", () => {
  expect(getMedian([])).toBeNull();
  expect(getMedian([5, 1, 900])).toBe(5);
  expect(getMedian([1, 10, 2, 3])).toBe(2.5);
});

test("costs and times are written in a short way", () => {
  expect([0, 400, 7265, 10_000, 5_120_000].map(formatCost)).toEqual(["$0.00", "under $0.001", "$0.007", "$0.01", "$5.12"]);
  expect([0.5, 14.7, 59.9, 95, 2880].map(formatDuration)).toEqual([
    "under 1 min",
    "14 min",
    "59 min",
    "1.6 hours",
    "2.0 days",
  ]);
});

test("a new company has an empty dashboard, and never sees another company's tickets", async () => {
  await createDemoCompany();
  const admin = await makeCompany();
  const empty = await getDashboard(admin.organizationId);
  expect(empty).toMatchObject({ openCount: 0, closedCount: 0, medianMinutes: null, costPerTicket: null });
  expect(empty.latestTickets).toEqual([]);
});

test("the dashboard adds up the AI cost of each ticket", async () => {
  const admin = await makeCompany();
  const maya = await addPerson(admin.organizationId, "maya", "employee");
  const tickets = await db
    .insert(schema.tickets)
    .values([1, 2].map((number) => ({ organizationId: admin.organizationId, number, employeeId: maya.userId, title: "x" })))
    .returning();
  await db.insert(schema.agentSteps).values(
    [100, 200].map((costMicros) => ({ ticketId: tickets[0].id, state: "done" as const, title: "x", detail: "", costMicros })),
  );
  expect(await getDashboard(admin.organizationId)).toMatchObject({ openCount: 2, costPerTicket: 150 });
});

test("the sample history of a demo company is complete", async () => {
  const organizationId = await createDemoCompany();
  const numbers = await getDashboard(organizationId);
  expect(numbers.closedCount).toBeGreaterThan(55);
  expect(numbers.openCount).toBe(2);
  expect(numbers.latestTickets[0].number).toBe(1000);

  const history = await db
    .select()
    .from(schema.tickets)
    .where(and(eq(schema.tickets.organizationId, organizationId), eq(schema.tickets.status, "solved")));
  for (const ticket of history) {
    expect(ticket.solvedAt!.getTime()).toBeGreaterThan(ticket.createdAt.getTime());
    expect(ticket.solvedAt!.getTime()).toBeLessThan(Date.now());
  }
});
