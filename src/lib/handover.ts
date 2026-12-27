// A short overview for the IT staff member who takes over a ticket: the problem,
// what was already tried, and a good next step.

import { FIX_STATUS_LABELS } from "./fixes/fix-options";
import type { FixRequest } from "./fixes/run-fix";
import type { Category } from "./ticket-options";
import type { getConversation, Ticket } from "./tickets";

type Conversation = Awaited<ReturnType<typeof getConversation>>;

// Used in basic mode. With AI, Claude suggests a step that fits the problem.
const NEXT_STEPS: Record<Category, string> = {
  email: "Ask for a screenshot, and check if webmail works.",
  account: "Check the sign-in history of this account before you change anything.",
  access: "Ask the manager of this team if the person needs this access.",
  printer: "Print a test page from another computer.",
  network: "Ask if colleagues nearby have the same problem.",
  hardware: "Check the warranty, and offer a replacement device.",
  software: "Ask for the exact error text and the version of the program.",
  other: "Ask one question to find out what the person needs.",
};

export function getHandover(ticket: Ticket, conversation: Conversation, requests: FixRequest[]) {
  const firstMessage = conversation.find((message) => message.author === "employee");

  const tried: string[] = [];
  for (const message of conversation) {
    for (const source of message.sources) {
      tried.push(`Showed the guide "${source.title}"`);
    }
  }
  for (const request of requests) {
    tried.push(`${request.title}: ${FIX_STATUS_LABELS[request.status].toLowerCase()}`);
  }

  let nextStep = ticket.staffNextStep || NEXT_STEPS[ticket.category];
  const lastRequest = requests[requests.length - 1];
  if (lastRequest?.status === "rejected") {
    nextStep = "Explain why the request was rejected, or ask for more information.";
  } else if (lastRequest?.status === "expired" && lastRequest.kind !== "reset_password") {
    nextStep = "Decide about the request that ran out, and ask the employee to send it again if it is fine.";
  } else if (lastRequest?.status === "failed") {
    nextStep = "Call the employee on a number you know, to check that it is really them.";
  }

  return { problem: ticket.staffSummary || firstMessage?.text || ticket.title, tried: tried, nextStep: nextStep };
}
