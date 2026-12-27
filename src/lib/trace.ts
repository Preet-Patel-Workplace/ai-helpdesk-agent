// Puts everything that happened on a ticket in one list, for the trace page.
// Only IT staff may see this, so the page checks the role first.

import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { STATUS_LABELS } from "./ticket-options";
import type { Ticket } from "./tickets";

const { agentSteps, messages } = schema;

export type TraceStep = typeof agentSteps.$inferSelect;

export type TraceEntry = {
  key: string;
  time: Date;
  heading: string;
  text: string; // the message, or empty if nobody wrote one
  steps: TraceStep[];
};

export async function getTrace(ticket: Ticket) {
  const messageRows = await db
    .select()
    .from(messages)
    .where(eq(messages.ticketId, ticket.id))
    .orderBy(asc(messages.id));
  const steps = await db
    .select()
    .from(agentSteps)
    .where(eq(agentSteps.ticketId, ticket.id))
    .orderBy(asc(agentSteps.id));

  // Every message, with the steps that belong to it.
  const entries: TraceEntry[] = messageRows.map((message) => ({
    key: "message-" + message.id,
    time: message.createdAt,
    heading: message.author === "agent" ? "The agent replied" : message.authorName + " wrote",
    text: message.text,
    steps: steps.filter((step) => step.messageId === message.id),
  }));
  entries.push(...groupLooseSteps(steps.filter((step) => step.messageId === null)));
  entries.sort((a, b) => a.time.getTime() - b.time.getTime());

  return { entries: entries, summary: summarize(ticket, steps) };
}

// Steps without a message. Steps that were saved together have exactly the same
// time, because PostgreSQL gives every row of a transaction the same now().
function groupLooseSteps(looseSteps: TraceStep[]): TraceEntry[] {
  const groups: TraceEntry[] = [];
  for (const step of looseSteps) {
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.time.getTime() === step.createdAt.getTime()) {
      lastGroup.steps.push(step);
      continue;
    }
    groups.push({
      key: "step-" + step.id,
      time: step.createdAt,
      heading: step.kind === "person" ? "The ticket was closed" : "The agent made a reply that was not used",
      text: step.kind === "person" ? "" : "Someone else changed the ticket while the agent was working.",
      steps: [step],
    });
  }
  return groups;
}

// The short answer to "why did this ticket end like this?".
export function summarize(ticket: Pick<Ticket, "status">, steps: TraceStep[]) {
  let lastAgentStep: TraceStep | null = null;
  let personAfterwards = ""; // what a person did after the last step of the agent
  let totalMs = 0;
  let costMicros = 0;
  let usedAi = false;

  for (const step of steps) {
    totalMs += step.durationMs ?? 0;
    costMicros += step.costMicros;
    usedAi = usedAi || step.model !== null;
    if (step.kind === "person") {
      personAfterwards = step.title;
    } else if (step.messageId !== null) {
      // A step without a message comes from a reply that was not used.
      lastAgentStep = step;
      personAfterwards = "";
    }
  }

  const status = STATUS_LABELS[ticket.status];
  return {
    result: personAfterwards ? `${status}. ${personAfterwards}.` : status,
    lastAction: lastAgentStep ? `${lastAgentStep.title}: ${lastAgentStep.detail}` : "Nothing yet",
    reason: lastAgentStep?.reason ?? "",
    totalMs: totalMs,
    costMicros: costMicros,
    usedAi: usedAi,
  };
}
