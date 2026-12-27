// Everything about tickets, except the agent's own work (see the agent folder):
// creating them, reading them, replying, handing over and marking as solved.

import { and, asc, desc, eq, inArray, lt, ne, notInArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { addAgentMessage, saveSteps } from "./agent-message";
import { cancelOpenRequests, closeOldRequests } from "./fixes/requests";
import { getGuideTitles } from "./guides";
import { isUnderLimit } from "./rate-limit";
import { hasRole, type Role } from "./roles";
import { type Category, CLOSED_STATUSES, getCategoriesOfTeam, type Priority, type Status, type Team } from "./ticket-options";

const { agentSteps, messages, organizations, tickets, users } = schema;

export type Ticket = typeof tickets.$inferSelect;

// A mistake the person can fix. Its message is shown on the page.
export class TicketError extends Error {}

// The signed-in person who opens or changes a ticket.
export type Viewer = {
  userId: string;
  name: string;
  role: Role;
  organizationId: string;
};

// If the agent has been "checking" for longer than this, something went wrong,
// and the employee may write again.
const AGENT_TIMEOUT_MINUTES = 2;

const MAX_TITLE_LENGTH = 80;

export const MAX_MESSAGE_LENGTH = 2000;
const MESSAGES_PER_HOUR = 30;

// Counts one message. The website and AI apps share this limit, so an app can't be
// used to send more.
export async function isUnderMessageLimit(userId: string): Promise<boolean> {
  return isUnderLimit("message:" + userId, MESSAGES_PER_HOUR, 60);
}

// ---------- Creating ----------

// viaApp is the name of the AI app that opens the ticket for this person, if any.
export async function createTicket(viewer: Viewer, text: string, viaApp = ""): Promise<Ticket> {
  return db.transaction(async (tx) => {
    // Adding 1 and reading the result in one query means that two tickets can
    // never get the same number.
    const companies = await tx
      .update(organizations)
      .set({ lastTicketNumber: sql`${organizations.lastTicketNumber} + 1` })
      .where(eq(organizations.id, viewer.organizationId))
      .returning({ number: organizations.lastTicketNumber });

    // The start of the message is the title until the agent writes a better one.
    let title = text;
    if (title.length > MAX_TITLE_LENGTH) {
      title = title.slice(0, MAX_TITLE_LENGTH - 3).trimEnd() + "...";
    }

    const newTickets = await tx
      .insert(tickets)
      .values({
        organizationId: viewer.organizationId,
        number: companies[0].number,
        employeeId: viewer.userId,
        title: title,
        viaApp: viaApp,
      })
      .returning();
    await tx.insert(messages).values({
      ticketId: newTickets[0].id,
      author: "employee",
      authorName: viewer.name,
      text: text,
    });
    return newTickets[0];
  });
}

// ---------- Reading ----------

export async function getMyTickets(viewer: Viewer): Promise<Ticket[]> {
  await closeOldRequests(viewer.organizationId);
  return db
    .select()
    .from(tickets)
    .where(and(eq(tickets.organizationId, viewer.organizationId), eq(tickets.employeeId, viewer.userId)))
    .orderBy(desc(tickets.updatedAt))
    .limit(100);
}

export type QueueFilters = {
  status: Status | "open" | "all";
  team?: Team;
  category?: Category;
  priority?: Priority;
};

// Every ticket in the company that fits the filters. Only for IT staff.
export async function getQueue(organizationId: string, filters: QueueFilters) {
  await closeOldRequests(organizationId);
  const conditions = [eq(tickets.organizationId, organizationId)];
  if (filters.status === "open") {
    conditions.push(notInArray(tickets.status, CLOSED_STATUSES));
  } else if (filters.status !== "all") {
    conditions.push(eq(tickets.status, filters.status));
  }
  if (filters.team) {
    conditions.push(inArray(tickets.category, getCategoriesOfTeam(filters.team)));
  }
  if (filters.category) {
    conditions.push(eq(tickets.category, filters.category));
  }
  if (filters.priority) {
    conditions.push(eq(tickets.priority, filters.priority));
  }

  const rows = await db
    .select({ ticket: tickets, employeeName: users.name })
    .from(tickets)
    .innerJoin(users, eq(users.id, tickets.employeeId))
    .where(and(...conditions))
    // Urgent tickets first, then the ones that have waited the longest.
    .orderBy(sql`array_position(ARRAY['urgent', 'high', 'normal', 'low'], ${tickets.priority})`, asc(tickets.createdAt))
    .limit(100);
  return rows.map((row) => ({ ...row.ticket, employeeName: row.employeeName }));
}

// Employees can open their own tickets. IT staff can open every ticket in their
// company. Returns null for any other ticket.
export async function getTicket(viewer: Viewer, number: number): Promise<Ticket | null> {
  await closeOldRequests(viewer.organizationId);
  const rows = await db
    .select()
    .from(tickets)
    .where(and(eq(tickets.organizationId, viewer.organizationId), eq(tickets.number, number)));
  if (rows.length === 0) {
    return null;
  }
  const ticket = rows[0];
  if (ticket.employeeId !== viewer.userId && !hasRole(viewer.role, "it_staff")) {
    return null;
  }
  return ticket;
}

// All messages of a ticket, each with the agent's steps and its source guides. The
// steps that only IT staff may see are left out. They are on the trace page.
export async function getConversation(ticket: Ticket) {
  const messageRows = await db
    .select()
    .from(messages)
    .where(eq(messages.ticketId, ticket.id))
    .orderBy(asc(messages.id));
  const stepRows = await db
    .select()
    .from(agentSteps)
    .where(eq(agentSteps.ticketId, ticket.id))
    .orderBy(asc(agentSteps.id));

  const allGuideIds = messageRows.flatMap((message) => message.guideIds);
  const sources = await getGuideTitles(ticket.organizationId, allGuideIds);

  return messageRows.map((message) => ({
    ...message,
    trail: stepRows.filter((step) => step.messageId === message.id && !step.isStaffOnly),
    sources: sources.filter((source) => message.guideIds.includes(source.id)),
  }));
}

// ---------- Changes ----------

async function getTicketOrFail(viewer: Viewer, number: number): Promise<Ticket> {
  const ticket = await getTicket(viewer, number);
  if (!ticket) {
    throw new TicketError("That ticket doesn't exist, or you can't open it.");
  }
  return ticket;
}

// Saves a new message from the person who opened the ticket. Returns the ticket,
// and tells whether the agent should answer it.
export async function addEmployeeMessage(viewer: Viewer, number: number, text: string) {
  const ticket = await getTicketOrFail(viewer, number);
  if (ticket.employeeId !== viewer.userId) {
    throw new TicketError("Only the person who opened this ticket can write here.");
  }

  // Once IT staff have the ticket, or while they decide about a fix, the agent
  // stays quiet.
  const agentAnswers = ticket.status !== "with_staff" && ticket.status !== "waiting_approval";

  await db.transaction(async (tx) => {
    if (agentAnswers) {
      const timeoutDate = new Date(Date.now() - AGENT_TIMEOUT_MINUTES * 60 * 1000);
      const changed = await tx
        .update(tickets)
        .set({ status: "checking", solvedAt: null, updatedAt: new Date() })
        .where(
          and(
            eq(tickets.id, ticket.id),
            notInArray(tickets.status, ["with_staff", "waiting_approval"]),
            // Don't start a second answer while the first is still being written.
            or(ne(tickets.status, "checking"), lt(tickets.updatedAt, timeoutDate)),
          ),
        )
        .returning();
      if (changed.length === 0) {
        throw new TicketError("Something changed on this ticket. Refresh the page, then send your message again.");
      }
    } else {
      await tx.update(tickets).set({ updatedAt: new Date() }).where(eq(tickets.id, ticket.id));
    }
    await tx.insert(messages).values({
      ticketId: ticket.id,
      author: "employee",
      authorName: viewer.name,
      text: text,
    });
  });

  return { ticket: ticket, agentAnswers: agentAnswers };
}

// A reply from IT staff. From then on, the ticket belongs to them.
export async function addStaffReply(viewer: Viewer, number: number, text: string) {
  const ticket = await getTicketOrFail(viewer, number);
  if (!hasRole(viewer.role, "it_staff")) {
    throw new TicketError("Only IT staff can reply here.");
  }
  await db.transaction(async (tx) => {
    const newMessages = await tx
      .insert(messages)
      .values({ ticketId: ticket.id, author: "staff", authorName: viewer.name, text: text })
      .returning();
    if (ticket.status !== "with_staff") {
      await saveSteps(tx, ticket.id, newMessages[0].id, [
        {
          kind: "person",
          state: "done",
          title: "Taken over by " + viewer.name,
          detail: "The agent stays quiet from now on",
          isStaffOnly: true,
        },
      ]);
    }
    await tx
      .update(tickets)
      .set({
        status: "with_staff",
        handedOverAt: ticket.handedOverAt ?? new Date(),
        solvedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(tickets.id, ticket.id));
  });
}

// The "Talk to a person" button.
export async function askForPerson(viewer: Viewer, number: number) {
  const ticket = await getTicketOrFail(viewer, number);
  await db.transaction(async (tx) => {
    const changed = await tx
      .update(tickets)
      .set({ status: "with_staff", handedOverAt: new Date(), solvedAt: null, updatedAt: new Date() })
      .where(and(eq(tickets.id, ticket.id), ne(tickets.status, "with_staff")))
      .returning();
    if (changed.length === 0) {
      return; // the button was pressed twice
    }
    await addAgentMessage(
      tx,
      ticket.id,
      "I passed your ticket to IT staff. They can read everything above, and they will reply here.",
      [
        {
          kind: "person",
          state: "waiting",
          title: "Passed to IT staff",
          detail: `${viewer.name} asked for a person`,
          reason: 'The button "Talk to a person" was pressed.',
        },
      ],
    );
  });
}

export async function markSolved(viewer: Viewer, number: number) {
  const ticket = await getTicketOrFail(viewer, number);
  await db.transaction(async (tx) => {
    const changed = await tx
      .update(tickets)
      .set({ status: "solved", solvedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(tickets.id, ticket.id), ne(tickets.status, "solved")))
      .returning();
    if (changed.length === 0) {
      return; // the button was pressed twice
    }
    const cancelledTitles = await cancelOpenRequests(tx, ticket.id);
    await saveSteps(tx, ticket.id, null, [
      {
        kind: "person",
        state: "done",
        title: "Marked as solved by " + viewer.name,
        detail: ticket.employeeId === viewer.userId ? "The person who opened the ticket" : "IT staff",
        facts: cancelledTitles.map((title) => "Request that is no longer needed: " + title),
        isStaffOnly: true,
      },
    ]);
  });
}
