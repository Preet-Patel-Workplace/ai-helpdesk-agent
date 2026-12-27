// The work behind each MCP tool. "caller" is the person who made the access key, and
// all rules use that person. Nothing here can approve a request or read a reset code.

import type { Caller } from "@/lib/access-keys";
import { runAgent, runRequestedFix } from "@/lib/agent/run-agent";
import { getGroups, getPrinters } from "@/lib/fixes/directory";
import { FIX_LABELS } from "@/lib/fixes/fix-options";
import type { FixWish } from "@/lib/fixes/plan-fix";
import { getRequestsOfTicket } from "@/lib/fixes/requests";
import { searchGuides as findGuides } from "@/lib/guides";
import { getSiteUrl } from "@/lib/site-url";
import { formatTicketNumber, readTicketNumber, STATUS_LABELS } from "@/lib/ticket-options";
import { createTicket, getConversation, getTicket, isUnderMessageLimit, type Ticket } from "@/lib/tickets";

// A mistake that the app can fix. Its message is sent back to the app.
export class ToolError extends Error {}

// ---------- Reading ----------

export async function searchGuides(caller: Caller, searchText: string): Promise<string> {
  const guides = await findGuides(caller.organizationId, searchText);
  if (guides.length === 0) {
    return "No guide fits these words. Use open_ticket to ask the helpdesk.";
  }
  return guides
    .map((guide) => [guide.title, guide.description, ...numberLines(guide.steps)].join("\n"))
    .join("\n\n");
}

// Only the caller's own tickets, also for IT staff. Tickets of other people can hold
// private text, and an outside app doesn't need it.
export async function checkTicket(caller: Caller, ticketNumber: string): Promise<string> {
  const number = readTicketNumber(ticketNumber.replace(/^HD-/i, ""));
  const ticket = await getTicket(caller, number);
  if (!ticket || ticket.employeeId !== caller.userId) {
    throw new ToolError("You have no ticket with this number.");
  }
  return describeTicket(ticket);
}

// ---------- Opening a ticket ----------

export async function openTicket(caller: Caller, problem: string): Promise<string> {
  await checkMessageLimit(caller);
  const ticket = await createTicket(caller, problem, caller.appName);
  await runAgent(ticket);
  return checkTicket(caller, String(ticket.number));
}

export async function askForFix(caller: Caller, wish: FixWish, reason: string): Promise<string> {
  // Check the names first, so a typing mistake doesn't open a ticket.
  if (wish.groupName !== "") {
    checkName("group", wish.groupName, await getGroups(caller.organizationId));
  }
  if (wish.printerName !== "") {
    checkName("printer", wish.printerName, await getPrinters(caller.organizationId));
  }
  await checkMessageLimit(caller);

  const lines = [FIX_LABELS[wish.kind].name];
  if (wish.personName) lines.push("Person: " + wish.personName);
  if (wish.groupName) lines.push("Group: " + wish.groupName);
  if (wish.printerName) lines.push("Printer: " + wish.printerName);
  lines.push("Reason: " + reason);
  const text = lines.join("\n");

  const ticket = await createTicket(caller, text, caller.appName);
  await runRequestedFix(ticket, wish, text, reason);
  return checkTicket(caller, String(ticket.number));
}

// ---------- Small helpers ----------

async function checkMessageLimit(caller: Caller) {
  if (!(await isUnderMessageLimit(caller.userId))) {
    throw new ToolError("This person has sent a lot of messages. Wait an hour, then try again.");
  }
}

function checkName(what: string, name: string, choices: { name: string }[]) {
  if (choices.some((choice) => choice.name.toLowerCase() === name.toLowerCase())) {
    return;
  }
  const names = choices.map((choice) => choice.name).join(", ");
  throw new ToolError(`There is no ${what} named "${name}". Choose one of these: ${names || "none"}.`);
}

function numberLines(steps: string[]): string[] {
  return steps.map((step, i) => `${i + 1}. ${step}`);
}

// What the app gets to know about a ticket, as plain text.
async function describeTicket(ticket: Ticket): Promise<string> {
  const conversation = await getConversation(ticket);
  const lastReply = conversation.filter((message) => message.author !== "employee").at(-1);
  const requests = await getRequestsOfTicket(ticket.id);

  const lines = [`Ticket: ${formatTicketNumber(ticket.number)}`, `Status: ${STATUS_LABELS[ticket.status]}`];
  if (lastReply) {
    lines.push(`Reply from ${lastReply.authorName}: ${lastReply.text}`, ...numberLines(lastReply.steps));
  }
  if (ticket.status === "waiting_approval") {
    lines.push("Nothing has changed yet. IT staff have to approve it on the website first.");
  }
  if (requests.at(-1)?.status === "needs_code" && ticket.status === "needs_reply") {
    // The code proves that a person is there, so it must not go through the app.
    lines.push("The person has to open the link and type the code there. Don't ask for the code in this chat.");
  }
  lines.push(`Link: ${getSiteUrl()}/tickets/${ticket.number}`);
  return lines.join("\n");
}
