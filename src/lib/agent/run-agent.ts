// The agent. It answers the newest message of a ticket in three steps:
//   1. sort the ticket       (sort-ticket.ts)
//   2. search the guides     (lib/guides.ts)
//   3. write the reply       (write-answer.ts)
// Each step is saved, so the employee and IT staff can see what happened.

import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { type FoundGuide, searchGuides } from "@/lib/guides";
import { isUnderLimit } from "@/lib/rate-limit";
import {
  type Category,
  CATEGORY_PHRASES,
  getTeam,
  type Priority,
  PRIORITY_LABELS,
  type Status,
} from "@/lib/ticket-options";
import type { Ticket } from "@/lib/tickets";
import { guessCategory, writeBasicAnswer } from "./basic-mode";
import { isClaudeSetUp, type Usage } from "./claude";
import { sortTicket } from "./sort-ticket";
import { type Answer, writeAnswer } from "./write-answer";

const { agentSteps, messages, organizations, tickets } = schema;

const ONE_DAY = 24 * 60; // in minutes

// How many replies may use AI each day. All demo visitors share one limit,
// because anyone can open the demo and every reply costs money.
const DEMO_REPLIES_PER_DAY = 50;
const COMPANY_REPLIES_PER_DAY = 300;

// The status a ticket gets after each kind of answer.
const STATUS_AFTER: Record<Answer["outcome"], Status> = {
  answered: "answered",
  question: "needs_reply",
  person: "with_staff",
  solved: "solved",
};

type Step = {
  state: "done" | "waiting";
  title: string;
  detail: string;
  usage?: Usage; // only for steps that used AI
};

// Everything the agent found out before it is saved.
type Result = {
  title: string;
  category: Category;
  priority: Priority;
  answer: Answer;
  steps: Step[];
};

export async function runAgent(ticket: Ticket) {
  const history = await db
    .select({ author: messages.author, text: messages.text, steps: messages.steps })
    .from(messages)
    .where(eq(messages.ticketId, ticket.id))
    .orderBy(asc(messages.id));

  let result: Result | null = null;
  if (await mayUseClaude(ticket.organizationId)) {
    try {
      result = await answerWithClaude(ticket, history);
    } catch (error) {
      // Claude is down, too slow, or gave no usable answer. The employee should
      // still get help, so we continue in basic mode.
      console.error("The agent couldn't use Claude", error);
    }
  }
  if (!result) {
    result = await answerInBasicMode(ticket, history);
  }

  await saveResult(ticket, result);
}

async function mayUseClaude(organizationId: string): Promise<boolean> {
  if (!isClaudeSetUp()) {
    return false;
  }
  const rows = await db
    .select({ isDemo: organizations.isDemo })
    .from(organizations)
    .where(eq(organizations.id, organizationId));
  if (rows[0].isDemo) {
    return isUnderLimit("ai:demo", DEMO_REPLIES_PER_DAY, ONE_DAY);
  }
  return isUnderLimit("ai:" + organizationId, COMPANY_REPLIES_PER_DAY, ONE_DAY);
}

type History = { author: string; text: string; steps: string[] }[];

async function answerWithClaude(ticket: Ticket, history: History): Promise<Result> {
  // JSON keeps the messages apart, so nobody can fake a message from the agent
  // by typing "agent: ..." in their own message.
  const conversation = JSON.stringify(history);

  const sorted = await sortTicket(conversation);
  const { category, priority, searchWords } = sorted.answer;

  const newestText = history[history.length - 1].text;
  const guides = await searchGuides(ticket.organizationId, searchWords + " " + newestText);

  const written = await writeAnswer(conversation, guides);

  return {
    title: sorted.answer.title.slice(0, 100) || ticket.title,
    category: category,
    priority: priority,
    answer: written.answer,
    steps: [
      { ...makeSortingStep(category, priority), usage: sorted.usage },
      makeSearchStep(guides),
      { ...makeAnswerStep(written.answer, guides), usage: written.usage },
    ],
  };
}

async function answerInBasicMode(ticket: Ticket, history: History): Promise<Result> {
  const newestText = history[history.length - 1].text;
  const isFirstMessage = history.length === 1;

  // Keep the category that the ticket already has when this is a later message.
  const category = isFirstMessage ? guessCategory(newestText) : ticket.category;
  const guides = await searchGuides(ticket.organizationId, newestText);
  const answer = writeBasicAnswer(guides, isFirstMessage);

  return {
    title: ticket.title,
    category: category,
    priority: ticket.priority,
    answer: answer,
    steps: [
      makeSortingStep(category, ticket.priority),
      makeSearchStep(guides),
      makeAnswerStep(answer, guides),
    ],
  };
}

// ---------- The steps shown to the employee ----------

function makeSortingStep(category: Category, priority: Priority): Step {
  return {
    state: "done",
    title: "Sorted as " + CATEGORY_PHRASES[category],
    detail: `${PRIORITY_LABELS[priority]} priority, ${getTeam(category)} team`,
  };
}

function makeSearchStep(guides: FoundGuide[]): Step {
  if (guides.length === 0) {
    return { state: "done", title: "Searched the guides", detail: "Nothing matches these words" };
  }
  const word = guides.length === 1 ? "guide" : "guides";
  return { state: "done", title: "Searched the guides", detail: `Read ${guides.length} possible ${word}` };
}

function makeAnswerStep(answer: Answer, guides: FoundGuide[]): Step {
  if (answer.outcome === "answered") {
    const usedGuides = guides.filter((guide) => answer.guideIds.includes(guide.id));
    return {
      state: "done",
      title: "Found a guide that fits",
      detail: usedGuides.map((guide) => guide.title).join(", "),
    };
  }
  if (answer.outcome === "question") {
    return { state: "waiting", title: "Asked a question", detail: "The reply helps to find the right guide" };
  }
  if (answer.outcome === "solved") {
    return { state: "done", title: "Closed the ticket", detail: "The problem is gone" };
  }
  return { state: "waiting", title: "Passed to IT staff", detail: "They can read this whole ticket" };
}

// ---------- Saving ----------

async function saveResult(ticket: Ticket, result: Result) {
  const status = STATUS_AFTER[result.answer.outcome];
  const now = new Date();

  await db.transaction(async (tx) => {
    // Save the reply only if the ticket is still waiting for it. Someone may have
    // pressed "Talk to a person" while the agent was working.
    const changed = await tx
      .update(tickets)
      .set({
        title: result.title,
        category: result.category,
        priority: result.priority,
        status: status,
        handedOverAt: status === "with_staff" ? now : ticket.handedOverAt,
        solvedAt: status === "solved" ? now : null,
        updatedAt: now,
      })
      .where(and(eq(tickets.id, ticket.id), eq(tickets.status, "checking")))
      .returning();

    let messageId: number | null = null;
    if (changed.length > 0) {
      const newMessages = await tx
        .insert(messages)
        .values({
          ticketId: ticket.id,
          author: "agent",
          authorName: "Helpdesk agent",
          text: result.answer.reply,
          steps: result.answer.steps,
          guideIds: result.answer.guideIds,
        })
        .returning();
      messageId = newMessages[0].id;
    }

    // The steps are always saved, because the AI calls cost money either way.
    const rows = result.steps.map((step) => ({
      ticketId: ticket.id,
      messageId: messageId,
      state: step.state,
      title: step.title,
      detail: step.detail,
      ...step.usage,
    }));
    await tx.insert(agentSteps).values(rows);
  });
}
