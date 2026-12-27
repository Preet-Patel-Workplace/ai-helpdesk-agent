// Saves what the agent says and does on a ticket.

import { type Database, schema } from "@/db";
import type { Usage } from "./agent/claude";
import type { StepKind } from "./ticket-options";

export const AGENT_NAME = "Helpdesk agent";

export type AgentStep = {
  kind: StepKind;
  state: "done" | "waiting";
  // The employee and IT staff see these two.
  title: string;
  detail: string;
  // Only IT staff see the next ones, on the trace page. Never put a code or a
  // password in here.
  reason?: string; // why the agent did this
  facts?: string[]; // what it looked at, for example "Wrong passwords: 5"
  isStaffOnly?: boolean; // hides the whole step from the employee
  durationMs?: number;
  usage?: Usage; // only for steps that used AI
};

// A step together with the moment it was finished.
export type TimedStep = AgentStep & { finishedAt: number };

// Call this right after the work of a step is done. The time between two steps
// then tells how long the second one took.
export function makeStep(step: AgentStep): TimedStep {
  return { ...step, finishedAt: Date.now() };
}

// Fills in how long each step took. startedAt is when the agent began.
export function addDurations(steps: TimedStep[], startedAt: number): AgentStep[] {
  return steps.map((step, i) => {
    const previousEnd = i === 0 ? startedAt : steps[i - 1].finishedAt;
    return { ...step, durationMs: Math.max(0, step.finishedAt - previousEnd) };
  });
}

// messageId is null when the step doesn't belong to a message.
export async function saveSteps(tx: Database, ticketId: string, messageId: number | null, steps: AgentStep[]) {
  if (steps.length === 0) {
    return;
  }
  const rows = steps.map((step) => ({
    ticketId: ticketId,
    messageId: messageId,
    kind: step.kind,
    state: step.state,
    title: step.title,
    detail: step.detail,
    reason: step.reason,
    facts: step.facts,
    isStaffOnly: step.isStaffOnly,
    durationMs: step.durationMs,
    ...step.usage,
  }));
  await tx.insert(schema.agentSteps).values(rows);
}

export async function addAgentMessage(tx: Database, ticketId: string, text: string, trail: AgentStep[]) {
  const newMessages = await tx
    .insert(schema.messages)
    .values({ ticketId: ticketId, author: "agent", authorName: AGENT_NAME, text: text })
    .returning();
  await saveSteps(tx, ticketId, newMessages[0].id, trail);
}
