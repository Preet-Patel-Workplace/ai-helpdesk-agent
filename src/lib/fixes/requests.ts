// The life of a fix request after the agent made it: saving it, the decision of
// IT staff, the code from the employee's phone, and running out of time.

import { and, asc, desc, eq, inArray, lt, notInArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { type Database, db, schema } from "@/db";
import { addToLog } from "@/lib/activity-log";
import { addAgentMessage, AGENT_NAME, type AgentStep } from "@/lib/agent-message";
import { formatTicketNumber, type Status } from "@/lib/ticket-options";
import { getAccount, sendPhoneMessage } from "./directory";
import type { FixStatus } from "./fix-options";
import { getFixMode } from "./fix-rules";
import type { FixPlan } from "./plan-fix";
import { hashCode } from "./reset-code";
import { getDecisionProblem } from "./rules";
import { type FixRequest, getFixResult, runFix } from "./run-fix";

const { directoryGroups, fixRequests, memberships, printers, tickets, users } = schema;

const MAX_CODE_TRIES = 3;

// A mistake the person can fix. Its message is shown on the page.
export class FixError extends Error {}

type Person = { userId: string; name: string; organizationId: string };

// ---------- Saving what the agent planned ----------

// Runs in the transaction that saves the agent's reply. So the fix and the words
// "your account is unlocked" are saved together, or not at all.
export async function savePlannedFix(tx: Database, plan: FixPlan, ticketNumber: number) {
  const request = plan.request;
  if (!request) {
    return;
  }
  if (request.status === "needs_code" && plan.code) {
    // Only the newest code works.
    await tx
      .update(fixRequests)
      .set({ status: "expired" })
      .where(and(eq(fixRequests.targetUserId, request.targetUserId), eq(fixRequests.status, "needs_code")));
    await sendPhoneMessage(tx, request.targetUserId, `${plan.code} is your helpdesk code. Never share it.`);
  }

  const newRequests = await tx.insert(fixRequests).values(request).returning();
  if (request.status === "done") {
    await runFix(tx, newRequests[0]);
    await addToLog(tx, {
      organizationId: request.organizationId,
      actorId: null,
      actorName: AGENT_NAME,
      action: "fix.done",
      summary: `Ran a fix: ${request.title} (${formatTicketNumber(ticketNumber)})`,
    });
  }
}

// ---------- Reading ----------

// The newest requests with this status, for the Approvals page.
export async function getRequests(organizationId: string, statuses: FixStatus[], limit: number) {
  await closeOldRequests(organizationId);
  const requesters = alias(users, "requesters"); // the users table under a second name
  return db
    .select({
      request: fixRequests,
      ticketNumber: tickets.number,
      viaApp: tickets.viaApp,
      requesterName: requesters.name,
      requesterDepartment: memberships.department,
    })
    .from(fixRequests)
    .innerJoin(tickets, eq(tickets.id, fixRequests.ticketId))
    .innerJoin(requesters, eq(requesters.id, fixRequests.requestedById))
    .innerJoin(memberships, eq(memberships.userId, fixRequests.requestedById))
    .where(and(eq(fixRequests.organizationId, organizationId), inArray(fixRequests.status, statuses)))
    // Waiting requests: the oldest first. Decided ones: the newest decision first.
    .orderBy(desc(fixRequests.decidedAt), asc(fixRequests.createdAt))
    .limit(limit);
}

export async function getRequestsOfTicket(ticketId: string): Promise<FixRequest[]> {
  return db.select().from(fixRequests).where(eq(fixRequests.ticketId, ticketId)).orderBy(asc(fixRequests.createdAt));
}

// ---------- Closing a request ----------

// Moves a request out of an open state. Returns false if it was already closed.
// The "where" is the important part: when two people press Approve at the same
// moment, only one of them gets true, so the fix runs only once.
async function closeRequest(
  tx: Database,
  request: FixRequest,
  status: FixStatus,
  decision: { decidedByName?: string } = {},
): Promise<boolean> {
  const changed = await tx
    .update(fixRequests)
    .set({ status: status, decidedAt: new Date(), ...decision })
    .where(and(eq(fixRequests.id, request.id), eq(fixRequests.status, request.status)))
    .returning();
  return changed.length > 0;
}

// Always lock the ticket before changing its request. If one action locked the
// ticket first and another the request first, both could wait for each other.
async function lockTicket(tx: Database, ticketId: string) {
  const rows = await tx.select().from(tickets).where(eq(tickets.id, ticketId)).for("update");
  return rows[0];
}

// Tells the employee what happened, and gives the ticket its new status.
async function finishTicket(tx: Database, ticketId: string, status: Status, text: string, trail: AgentStep[]) {
  await addAgentMessage(tx, ticketId, text, trail);
  await tx
    .update(tickets)
    .set({ status: status, updatedAt: new Date(), ...(status === "with_staff" && { handedOverAt: new Date() }) })
    // If a person already took over, or the ticket is solved, that stays.
    .where(and(eq(tickets.id, ticketId), notInArray(tickets.status, ["with_staff", "solved"])));
}

// ---------- Approve or reject ----------

export async function decideRequest(decider: Person, requestId: string, isApproved: boolean) {
  await closeOldRequests(decider.organizationId);

  const rows = await db
    .select({ request: fixRequests, groupName: directoryGroups.name, printerName: printers.name })
    .from(fixRequests)
    .leftJoin(directoryGroups, eq(directoryGroups.id, fixRequests.groupId))
    .leftJoin(printers, eq(printers.id, fixRequests.printerId))
    .where(and(eq(fixRequests.id, requestId), eq(fixRequests.organizationId, decider.organizationId)));
  if (rows.length === 0 || rows[0].request.status !== "waiting") {
    throw new FixError("This request is no longer waiting. Refresh the page to see what happened.");
  }
  const { request, groupName, printerName } = rows[0];

  const problem = getDecisionProblem(request, decider.userId);
  if (problem) {
    throw new FixError(problem);
  }
  const target = await getAccount(decider.organizationId, request.targetUserId);
  if (isApproved && !target) {
    throw new FixError("This person's access is off, so the fix can't run. Reject the request instead.");
  }
  // An admin may have turned this fix off after the request was made.
  if (isApproved && (await getFixMode(decider.organizationId, request.kind)) === "off") {
    throw new FixError("This fix is turned off in the fix rules, so it can't run. Reject the request instead.");
  }

  await db.transaction(async (tx) => {
    const ticket = await lockTicket(tx, request.ticketId);
    const closed = await closeRequest(tx, request, isApproved ? "approved" : "rejected", { decidedByName: decider.name });
    if (!closed) {
      throw new FixError("Someone else has just decided this. Refresh the page to see the result.");
    }

    if (isApproved) {
      const startedAt = Date.now();
      await runFix(tx, request);
      const durationMs = Date.now() - startedAt;
      const isForSelf = request.requestedById === request.targetUserId;
      const result = getFixResult(request.kind, isForSelf ? null : target!.name, groupName ?? printerName ?? "");
      await finishTicket(tx, ticket.id, "fixed", result.reply, [
        { kind: "person", state: "done", title: "Approved by " + decider.name, detail: "IT staff" },
        {
          kind: "act",
          state: "done",
          title: result.title,
          detail: "Ran once, after the approval",
          reason: `${decider.name} approved the request.`,
          facts: ["Request: " + request.title],
          durationMs: durationMs,
        },
      ]);
    } else {
      await finishTicket(
        tx,
        ticket.id,
        "with_staff",
        "IT staff didn't approve this request, so nothing was changed. They have your ticket now and will reply here.",
        [
          {
            kind: "person",
            state: "waiting",
            title: "Rejected by " + decider.name,
            detail: "Your ticket is with IT staff",
            facts: ["Request: " + request.title],
          },
        ],
      );
    }

    await addToLog(tx, {
      organizationId: decider.organizationId,
      actorId: decider.userId,
      actorName: decider.name,
      action: isApproved ? "fix.approved" : "fix.rejected",
      summary: `${isApproved ? "Approved" : "Rejected"}: ${request.title} (${formatTicketNumber(ticket.number)})`,
    });
  });
}

// ---------- The code before a password reset ----------

// Returns a message if the code is wrong. This doesn't throw an error, because
// that would undo the transaction and the wrong try wouldn't be counted.
export async function checkResetCode(person: Person, requestId: string, code: string): Promise<string | null> {
  // An admin may have changed the rule after the code was sent.
  if ((await getFixMode(person.organizationId, "reset_password")) !== "auto") {
    return 'The rules for this fix have changed. Write "reset my password" to start again.';
  }

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(fixRequests)
      .where(
        and(
          eq(fixRequests.id, requestId),
          eq(fixRequests.organizationId, person.organizationId),
          eq(fixRequests.targetUserId, person.userId), // only the owner of the account
        ),
      );
    if (rows.length === 0) {
      return "This code can't be used here.";
    }

    const ticket = await lockTicket(tx, rows[0].ticketId);
    // Read the request again now that we have the lock, so two tries at the same
    // moment are counted as two.
    const [request] = await tx.select().from(fixRequests).where(eq(fixRequests.id, requestId));
    if (request.status !== "needs_code" || request.expiresAt! < new Date()) {
      return 'This code has run out. Write "reset my password" to get a new one.';
    }

    if (hashCode(request.id, code) !== request.codeHash) {
      const tries = request.codeTries + 1;
      await tx.update(fixRequests).set({ codeTries: tries }).where(eq(fixRequests.id, request.id));
      if (tries < MAX_CODE_TRIES) {
        const left = MAX_CODE_TRIES - tries;
        return `That code isn't right. You have ${left} ${left === 1 ? "try" : "tries"} left.`;
      }
      await closeRequest(tx, request, "failed");
      await finishTicket(
        tx,
        ticket.id,
        "with_staff",
        "The code was wrong three times, so I stopped the reset and passed your ticket to IT staff. They will reply here.",
        [
          {
            kind: "act",
            state: "waiting",
            title: "Stopped the reset",
            detail: "Three wrong codes",
            reason: "Someone who doesn't have the phone could be guessing.",
          },
        ],
      );
      return null; // the ticket now shows what happened
    }

    await closeRequest(tx, request, "done");
    const startedAt = Date.now();
    await runFix(tx, request);
    const durationMs = Date.now() - startedAt;
    const result = getFixResult("reset_password", null, "");
    await finishTicket(tx, ticket.id, "fixed", result.reply, [
      {
        kind: "read",
        state: "done",
        title: "Checked your code",
        detail: "It matches the one on your phone",
        facts: [`Wrong tries before this: ${request.codeTries}`],
      },
      {
        kind: "act",
        state: "done",
        title: result.title,
        detail: "To the phone on file",
        reason: "The right code shows that the employee has the phone.",
        durationMs: durationMs,
      },
    ]);
    await addToLog(tx, {
      organizationId: person.organizationId,
      actorId: null,
      actorName: AGENT_NAME,
      action: "fix.done",
      summary: `Ran a fix: ${request.title} (${formatTicketNumber(ticket.number)})`,
    });
    return null;
  });
}

// ---------- Requests that nobody finished ----------

// An approval request runs out after 24 hours. There is no timer: the pages that
// show tickets and requests call this first, so nobody ever sees an old one.
export async function closeOldRequests(organizationId: string) {
  const oldRequests = await db
    .select()
    .from(fixRequests)
    .where(
      and(
        eq(fixRequests.organizationId, organizationId),
        eq(fixRequests.status, "waiting"),
        lt(fixRequests.expiresAt, new Date()),
      ),
    );
  for (const request of oldRequests) {
    await db.transaction(async (tx) => {
      await lockTicket(tx, request.ticketId);
      if (await closeRequest(tx, request, "expired")) {
        await finishTicket(
          tx,
          request.ticketId,
          "with_staff",
          "Nobody decided within 24 hours, so nothing was changed. IT staff have your ticket now and will reply here.",
          [
            {
              kind: "act",
              state: "waiting",
              title: "The request ran out",
              detail: "Your ticket is with IT staff",
              reason: "A request runs out after 24 hours, so that an old one can't be approved by accident.",
              facts: ["Request: " + request.title],
            },
          ],
        );
      }
    });
  }
}

// When a ticket is solved, its open requests are not needed anymore. The caller
// has already locked the ticket. Returns the titles of the cancelled requests.
export async function cancelOpenRequests(tx: Database, ticketId: string): Promise<string[]> {
  const cancelled = await tx
    .update(fixRequests)
    .set({ status: "cancelled" })
    .where(and(eq(fixRequests.ticketId, ticketId), inArray(fixRequests.status, ["waiting", "needs_code"])))
    .returning();
  return cancelled.map((request) => request.title);
}
