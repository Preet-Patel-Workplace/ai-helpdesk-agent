// Tests the trace page's data: every step with its reason, in the right order,
// and nothing in it that nobody may see. These tickets are answered without AI.

import { eq } from "drizzle-orm";
import { beforeAll, expect, test, vi } from "vitest";
import { db, schema } from "@/db";
import { addDurations, type TimedStep } from "@/lib/agent-message";
import { runAgent } from "@/lib/agent/run-agent";
import { createDemoCompany, findDemoUserId } from "@/lib/demo";
import { getAccount } from "@/lib/fixes/directory";
import { checkResetCode, decideRequest } from "@/lib/fixes/requests";
import { formatMilliseconds } from "@/lib/format";
import { addStaffReply, createTicket, getConversation, getTicket, markSolved, type Viewer } from "@/lib/tickets";
import { getTrace } from "@/lib/trace";

beforeAll(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
});

async function openCompany() {
  const organizationId = await createDemoCompany();
  const maya: Viewer = {
    organizationId,
    userId: (await findDemoUserId(organizationId, "employee"))!,
    name: "Maya Okafor",
    role: "employee",
  };
  const sam: Viewer = {
    organizationId,
    userId: (await findDemoUserId(organizationId, "it_staff"))!,
    name: "Sam Rivera",
    role: "it_staff",
  };
  return { maya, sam };
}

async function report(viewer: Viewer, text: string) {
  const ticket = await createTicket(viewer, text);
  await runAgent(ticket);
  return ticket.number;
}

async function readTrace(viewer: Viewer, number: number) {
  const ticket = (await getTicket(viewer, number))!;
  const trace = await getTrace(ticket);
  return { ...trace, ticket, steps: trace.entries.flatMap((entry) => entry.steps) };
}

test("a fix shows what was read, decided and done, and every step has a time", async () => {
  const { maya } = await openCompany();
  const number = await report(maya, "I am locked out of my account");
  const { entries, steps, summary, ticket } = await readTrace(maya, number);

  expect(entries.map((entry) => entry.heading)).toEqual(["Maya Okafor wrote", "The agent replied"]);
  expect(steps.map((step) => `${step.kind}: ${step.title}`)).toEqual([
    "read: Read the ticket",
    "decide: Chose to work without AI",
    "decide: Sorted as an account problem",
    "decide: Looked for a quick fix",
    "read: Confirmed that it is your own account",
    "read: Checked the lock",
    "decide: Checked the fix rules",
    "act: Unlocked the account",
  ]);
  expect(steps.every((step) => step.durationMs !== null && step.durationMs >= 0)).toBe(true);
  expect(steps[1].reason).toBe("The AI isn't connected yet.");
  expect(steps[2].reason).toContain('"locked"');
  expect(steps[5].facts).toContain("Wrong passwords: 5");
  expect(summary).toMatchObject({
    result: "Fixed",
    reason: "None of the rules asks for approval.",
    usedAi: false,
    costMicros: 0,
  });

  // The employee gets the short version.
  const conversation = await getConversation(ticket);
  expect(conversation[1].trail.map((step) => step.title)).toEqual([
    "Sorted as an account problem",
    "Confirmed that it is your own account",
    "Checked the lock",
    "Unlocked the account",
  ]);
});

test("an answer from a guide shows which guides were compared", async () => {
  const { maya } = await openCompany();
  const { steps, summary } = await readTrace(maya, await report(maya, "My Outlook keeps crashing"));
  const search = steps.find((step) => step.title === "Searched the guides")!;
  expect(search.facts).toContain("Outlook closes on start: 2 words match its title or keywords");
  expect(summary.lastAction).toBe("Found a guide that fits: Outlook closes on start");
  expect(summary.reason).toContain("best match");
});

test("a handover gives the reason", async () => {
  const { maya } = await openCompany();
  const other = await readTrace(maya, await report(maya, "Please unlock Tomas Ruiz"));
  expect(other.summary.reason).toContain("Only IT staff can ask");
  expect(other.steps.flatMap((step) => step.facts)).toContain("Asked by: Maya Okafor (Employee)");
});

test("an approval, and who closed the ticket, are part of the trace", async () => {
  const { maya, sam } = await openCompany();
  const number = await report(maya, "I need access to the Finance drive");
  const waiting = await readTrace(sam, number);
  expect(waiting.summary.reason).toContain("1,280 shared files");

  const requests = await db
    .select()
    .from(schema.fixRequests)
    .where(eq(schema.fixRequests.ticketId, waiting.ticket.id));
  await decideRequest(sam, requests[0].id, true);
  const approved = await readTrace(sam, number);
  expect(approved.steps.at(-1)).toMatchObject({ kind: "act", reason: "Sam Rivera approved the request." });
  expect(approved.summary.result).toBe("Fixed");

  await markSolved(maya, number);
  await markSolved(maya, number); // pressing twice adds nothing
  const { entries, summary } = await readTrace(sam, number);
  expect(entries.map((entry) => entry.heading)).toEqual([
    "Maya Okafor wrote",
    "The agent replied",
    "The agent replied",
    "The ticket was closed",
  ]);
  expect(summary.result).toBe("Solved. Marked as solved by Maya Okafor.");
  expect(summary.lastAction).toContain("Added to Finance drive");
});

test("closing a ticket says which request was cancelled", async () => {
  const { maya, sam } = await openCompany();
  const number = await report(maya, "I need access to the HR drive");
  await markSolved(maya, number);
  const { steps } = await readTrace(sam, number);
  expect(steps.at(-1)!.facts).toEqual(["Request that is no longer needed: Add Maya Okafor to the HR drive group"]);
});

test("it shows when IT staff take over, but only once", async () => {
  const { maya, sam } = await openCompany();
  const number = await report(maya, "My Outlook keeps crashing");
  await addStaffReply(sam, number, "I will have a look.");
  await addStaffReply(sam, number, "Done.");
  const { steps, summary } = await readTrace(sam, number);
  expect(steps.filter((step) => step.title === "Taken over by Sam Rivera")).toHaveLength(1);
  expect(summary.result).toBe("With IT staff. Taken over by Sam Rivera.");
});

test("the code for a password reset is never in the trace", async () => {
  const { maya, sam } = await openCompany();
  const number = await report(maya, "I forgot my password");
  const account = await getAccount(maya.organizationId, maya.userId);
  const code = /\d{6}/.exec(account!.phoneMessage)![0];
  const before = await readTrace(sam, number);
  expect(JSON.stringify(before.steps.map((step) => [step.title, step.detail, step.reason, step.facts]))).not.toContain(code);

  const [request] = await db
    .select()
    .from(schema.fixRequests)
    .where(eq(schema.fixRequests.ticketId, before.ticket.id));
  await checkResetCode(maya, request.id, code === "000000" ? "111111" : "000000");
  expect(await checkResetCode(maya, request.id, code)).toBeNull();
  const after = await readTrace(sam, number);
  expect(JSON.stringify(after.steps.map((step) => [step.title, step.detail, step.reason, step.facts]))).not.toContain(code);
  expect(after.steps.flatMap((step) => step.facts)).toContain("Wrong tries before this: 1");
});

test("the time of a step is the time since the step before it", () => {
  const step = { kind: "read", state: "done", title: "x", detail: "" } as const;
  const timed: TimedStep[] = [
    { ...step, finishedAt: 1010 },
    { ...step, finishedAt: 1250 },
  ];
  expect(addDurations(timed, 1000).map((one) => one.durationMs)).toEqual([10, 240]);
  expect([0, 12, 1240].map(formatMilliseconds)).toEqual(["under 1 ms", "12 ms", "1.2 s"]);
});
