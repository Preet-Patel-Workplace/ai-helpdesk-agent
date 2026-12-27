// The agent. It answers the newest message of a ticket in these steps:
//   1. sort the ticket                    (sort-ticket.ts)
//   2. search the guides                  (lib/guides.ts)
//   3. write the reply, or choose a fix   (write-answer.ts)
//   4. if a fix was chosen, check the rules and run it or ask IT staff (lib/fixes)
// Each step is saved, so the employee and IT staff can see what happened.

import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { AGENT_NAME, type AgentStep } from "@/lib/agent-message";
import { getAccount, getGroups, getPrinters } from "@/lib/fixes/directory";
import { type FixPlan, type FixWish, planFix } from "@/lib/fixes/plan-fix";
import { savePlannedFix } from "@/lib/fixes/requests";
import { type FoundGuide, searchGuides } from "@/lib/guides";
import { isUnderLimit } from "@/lib/rate-limit";
import { isUnderSpendingLimit } from "@/lib/spending";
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
import { findFixInText } from "./find-fix";
import { sortTicket } from "./sort-ticket";
import { type Answer, type FixChoices, writeAnswer } from "./write-answer";

const { agentSteps, messages, organizations, tickets } = schema;

const ONE_DAY = 24 * 60; // in minutes

// How many replies may use AI each day. All demo visitors share one limit,
// because anyone can open the demo and every reply costs money.
const DEMO_REPLIES_PER_DAY = 50;
const COMPANY_REPLIES_PER_DAY = 300;

// The status a ticket gets after each kind of answer.
const STATUS_AFTER: Record<Answer["outcome"] | FixPlan["outcome"], Status> = {
  answered: "answered",
  question: "needs_reply",
  person: "with_staff",
  solved: "solved",
  fixed: "fixed",
  waiting: "waiting_approval",
};

type Step = AgentStep & {
  usage?: Usage; // only for steps that used AI
};

// Everything the agent found out before it is saved.
type Result = {
  title: string;
  category: Category;
  priority: Priority;
  answer: Answer | FixPlan;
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
  if (!isClaudeSetUp() || !(await isUnderSpendingLimit(organizationId))) {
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

  const sorted = await sortTicket(ticket.organizationId, conversation);
  const { category, priority, searchWords } = sorted.answer;

  const newestText = history[history.length - 1].text;
  const guides = await searchGuides(ticket.organizationId, searchWords + " " + newestText);

  const written = await writeAnswer(ticket.organizationId, conversation, guides, await getFixChoices(ticket));

  const firstSteps: Step[] = [
    { ...makeSortingStep(category, priority), usage: sorted.usage },
    makeSearchStep(guides),
  ];
  const sameFields = { title: sorted.answer.title.slice(0, 100) || ticket.title, category, priority };

  // "kind" is only there when Claude asks for a fix.
  if ("kind" in written.answer) {
    const wish = written.answer;
    const plan = await planFix(ticket, wish, newestText);
    const chooseStep: Step = {
      state: "done",
      title: plan ? "Chose a fix" : "Checked for a quick fix",
      detail: plan ? FIX_PHRASES[wish.kind] : "Nothing to fix there",
      usage: written.usage,
    };
    const answer = plan ?? writeBasicAnswer(guides, true);
    const lastSteps = "trail" in answer ? answer.trail : [makeAnswerStep(answer, guides)];
    return { ...sameFields, answer: answer, steps: [...firstSteps, chooseStep, ...lastSteps] };
  }

  return {
    ...sameFields,
    answer: written.answer,
    steps: [...firstSteps, { ...makeAnswerStep(written.answer, guides), usage: written.usage }],
  };
}

// Used in the step "Chose a fix".
const FIX_PHRASES: Record<FixWish["kind"], string> = {
  unlock_account: "Unlock an account",
  reset_password: "Reset a password",
  add_to_group: "Ask for access",
  clear_print_queue: "Clear a print queue",
};

// The groups and printers that Claude may name. Returns null if this employee has
// no account in the simulated company, because then no fix can run.
async function getFixChoices(ticket: Ticket): Promise<FixChoices | null> {
  if (!(await getAccount(ticket.organizationId, ticket.employeeId))) {
    return null;
  }
  const groups = await getGroups(ticket.organizationId);
  const printers = await getPrinters(ticket.organizationId);
  return {
    groupNames: groups.map((group) => group.name),
    printerNames: printers.map((printer) => printer.name),
  };
}

async function answerInBasicMode(ticket: Ticket, history: History): Promise<Result> {
  const newestText = history[history.length - 1].text;
  const isFirstMessage = history.length === 1;

  // Keep the category that the ticket already has when this is a later message.
  const category = isFirstMessage ? guessCategory(newestText) : ticket.category;
  const sameFields = { title: ticket.title, category: category, priority: ticket.priority };
  const sortingStep = makeSortingStep(category, ticket.priority);

  const wish = await findFixInText(ticket.organizationId, newestText);
  const plan = wish && (await planFix(ticket, wish, newestText));
  if (plan) {
    return { ...sameFields, answer: plan, steps: [sortingStep, ...plan.trail] };
  }

  const guides = await searchGuides(ticket.organizationId, newestText);
  const answer = writeBasicAnswer(guides, isFirstMessage);
  return {
    ...sameFields,
    answer: answer,
    steps: [sortingStep, makeSearchStep(guides), makeAnswerStep(answer, guides)],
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
  const answer = result.answer;
  const status = STATUS_AFTER[answer.outcome];
  // A FixPlan has a trail. A normal answer has steps and guides instead.
  const plan = "trail" in answer ? answer : null;
  const normalAnswer = "trail" in answer ? null : answer;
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
        staffSummary: normalAnswer?.staffSummary ?? "",
        staffNextStep: normalAnswer?.staffNextStep ?? "",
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
          authorName: AGENT_NAME,
          text: answer.reply,
          steps: normalAnswer?.steps ?? [],
          guideIds: normalAnswer?.guideIds ?? [],
        })
        .returning();
      messageId = newMessages[0].id;
      if (plan) {
        await savePlannedFix(tx, plan, ticket.number);
      }
    }

    // If the reply was dropped, no fix ran. Then save only the steps that used AI,
    // because they cost money either way.
    const steps = changed.length > 0 ? result.steps : result.steps.filter((step) => step.usage);
    if (steps.length === 0) {
      return;
    }
    const rows = steps.map((step) => ({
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
