"use server";

// The buttons and forms on the chat and ticket pages.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import type { FormResult } from "@/components/ui/form-message";
import { runAgent } from "@/lib/agent/run-agent";
import { requireRole } from "@/lib/current-user";
import { isUnderLimit } from "@/lib/rate-limit";
import {
  addEmployeeMessage,
  addStaffReply,
  askForPerson,
  createTicket,
  getTicket,
  markSolved,
  type Ticket,
  TicketError,
} from "@/lib/tickets";

const MESSAGES_PER_HOUR = 30;

const messageFormat = z
  .string()
  .transform((text) => text.replaceAll("\0", "").trim()) // PostgreSQL can't store \0
  .pipe(z.string().min(1).max(2000));

// Checks the text and the hourly limit. Returns the text, or an error to show.
async function readMessage(form: FormData, userId: string): Promise<{ text: string; error?: string }> {
  const result = messageFormat.safeParse(form.get("message"));
  if (!result.success) {
    return { text: "", error: "Write a message of up to 2,000 characters." };
  }
  if (!(await isUnderLimit("message:" + userId, MESSAGES_PER_HOUR, 60))) {
    return { text: "", error: "You have sent a lot of messages. Wait an hour, then try again." };
  }
  return { text: result.data };
}

// The message is already saved when this runs. So if the agent fails, nothing is
// lost, and the employee can still ask for a person.
async function letAgentAnswer(ticket: Ticket) {
  try {
    await runAgent(ticket);
  } catch (error) {
    console.error("The agent failed on ticket " + ticket.id, error);
  }
}

// Report a problem: opens a new ticket, lets the agent answer, and shows it.
export async function reportProblemAction(previous: FormResult, form: FormData): Promise<FormResult> {
  const user = await requireRole("employee");
  const message = await readMessage(form, user.userId);
  if (message.error) {
    return { error: message.error };
  }

  const ticket = await createTicket(user, message.text);
  await letAgentAnswer(ticket);
  redirect("/tickets/" + ticket.number);
}

// A new message on an existing ticket, from the employee or from IT staff.
export async function sendReplyAction(
  ticketNumber: number,
  previous: FormResult,
  form: FormData,
): Promise<FormResult> {
  const user = await requireRole("employee");
  const message = await readMessage(form, user.userId);
  if (message.error) {
    return { error: message.error };
  }

  try {
    const ticket = await getTicket(user, ticketNumber);
    if (ticket && ticket.employeeId !== user.userId) {
      await addStaffReply(user, ticketNumber, message.text);
    } else {
      const saved = await addEmployeeMessage(user, ticketNumber, message.text);
      if (saved.agentAnswers) {
        await letAgentAnswer(saved.ticket);
      }
    }
  } catch (error) {
    if (error instanceof TicketError) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath("/", "layout"); // the ticket also shows in lists
  return {};
}

export async function askForPersonAction(ticketNumber: number) {
  const user = await requireRole("employee");
  await askForPerson(user, ticketNumber);
  revalidatePath("/", "layout");
}

export async function markSolvedAction(ticketNumber: number) {
  const user = await requireRole("employee");
  await markSolved(user, ticketNumber);
  revalidatePath("/", "layout");
}
