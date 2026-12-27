// Saves a message from the agent on a ticket, together with its steps.

import { type Database, schema } from "@/db";

export const AGENT_NAME = "Helpdesk agent";

export type AgentStep = {
  state: "done" | "waiting";
  title: string;
  detail: string;
};

export async function addAgentMessage(tx: Database, ticketId: string, text: string, trail: AgentStep[]) {
  const newMessages = await tx
    .insert(schema.messages)
    .values({ ticketId: ticketId, author: "agent", authorName: AGENT_NAME, text: text })
    .returning();
  const rows = trail.map((step) => ({ ...step, ticketId: ticketId, messageId: newMessages[0].id }));
  await tx.insert(schema.agentSteps).values(rows);
}
