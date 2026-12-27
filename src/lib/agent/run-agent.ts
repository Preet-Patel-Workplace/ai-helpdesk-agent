// The agent. It answers the newest message of a ticket in these steps:
//   1. sort the ticket                    (sort-ticket.ts)
//   2. search the guides                  (lib/guides.ts)
//   3. write the reply, or choose a fix   (write-answer.ts)
//   4. if a fix was chosen, check the rules and run it or ask IT staff (lib/fixes)
// Each step is described in steps.ts and saved. The employee sees a short version,
// and IT staff see every step with its reason on the trace page (lib/trace.ts).

import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDurations, AGENT_NAME, type AgentStep, saveSteps, type TimedStep } from "@/lib/agent-message";
import { getAccount, getGroups, getPrinters } from "@/lib/fixes/directory";
import { FIX_LABELS, type FixKind } from "@/lib/fixes/fix-options";
import { type FixPlan, type FixWish, planFix } from "@/lib/fixes/plan-fix";
import { savePlannedFix } from "@/lib/fixes/requests";
import { searchGuides } from "@/lib/guides";
import { isUnderLimit } from "@/lib/rate-limit";
import { isUnderSpendingLimit } from "@/lib/spending";
import type { Category, Priority, Status } from "@/lib/ticket-options";
import type { Ticket } from "@/lib/tickets";
import { guessCategory, writeBasicAnswer } from "./basic-mode";
import { isClaudeSetUp, UnusableAnswerError } from "./claude";
import { findFixInText } from "./find-fix";
import { sortTicket } from "./sort-ticket";
import {
  makeAiProblemStep,
  makeAnswerStep,
  makeAppStep,
  makeBasicChoiceStep,
  makeChoiceStep,
  makeModeStep,
  makeReadingStep,
  makeSearchStep,
  makeSortingStep,
} from "./steps";
import { type Answer, type FixChoices, writeAnswer } from "./write-answer";

const { messages, organizations, tickets } = schema;

const ONE_DAY = 24 * 60; // in minutes

// How many replies may use AI each day. All demo visitors share one limit,
// because anyone can open the demo and every reply costs money.
const DEMO_REPLIES_PER_DAY = 50;
const COMPANY_REPLIES_PER_DAY = 300;

const MAX_REASON_LENGTH = 300;

// The status a ticket gets after each kind of answer.
const STATUS_AFTER: Record<Answer["outcome"] | FixPlan["outcome"], Status> = {
  answered: "answered",
  question: "needs_reply",
  person: "with_staff",
  solved: "solved",
  fixed: "fixed",
  waiting: "waiting_approval",
};

// The category of a ticket when an app asks for a fix directly.
const FIX_CATEGORIES: Record<FixKind, Category> = {
  unlock_account: "account",
  reset_password: "account",
  add_to_group: "access",
  clear_print_queue: "printer",
};

// Everything the agent found out before it is saved.
type Result = {
  title: string;
  category: Category;
  priority: Priority;
  answer: Answer | FixPlan;
  steps: TimedStep[];
};

export async function runAgent(ticket: Ticket) {
  const startedAt = Date.now();
  const history = await db
    .select({ author: messages.author, text: messages.text, steps: messages.steps })
    .from(messages)
    .where(eq(messages.ticketId, ticket.id))
    .orderBy(asc(messages.id));
  const steps = [makeReadingStep(history.length)];
  if (ticket.viaApp !== "" && history.length === 1) {
    steps.push(makeAppStep(ticket.viaApp, null));
  }

  const whyNoAi = await getReasonWithoutAi(ticket.organizationId);
  steps.push(makeModeStep(whyNoAi));

  let result: Result | null = null;
  if (whyNoAi === null) {
    const aiSteps: TimedStep[] = [];
    try {
      result = await answerWithClaude(ticket, history, aiSteps);
    } catch (error) {
      // Claude is down, too slow, or gave no usable answer. The employee should
      // still get help, so we continue in basic mode.
      console.error("The agent couldn't use Claude", error);
      // Basic mode starts from the beginning, so the employee doesn't need to see
      // the unfinished steps. IT staff still see them, and what they cost.
      steps.push(...aiSteps.map((step) => ({ ...step, isStaffOnly: true })));
      if (error instanceof UnusableAnswerError) {
        steps.push(makeAiProblemStep(error.message, error.usage));
      } else {
        steps.push(makeAiProblemStep("The AI couldn't be reached, or stopped with an error."));
      }
    }
  }
  if (!result) {
    result = await answerInBasicMode(ticket, history);
  }

  const allSteps = addDurations([...steps, ...result.steps], startedAt);
  await saveResult(ticket, result, allSteps);
}

// An AI app asked for one fix directly (see lib/mcp). There is no text to understand, so
// this needs no AI. The rules are the same: planFix decides if the fix may run.
export async function runRequestedFix(ticket: Ticket, wish: FixWish, text: string, reason: string) {
  const startedAt = Date.now();
  const steps = [makeAppStep(ticket.viaApp, wish)];

  let answer: Answer | FixPlan;
  const plan = await planFix(ticket, wish, reason);
  if (plan) {
    steps.push(...plan.trail);
    answer = plan;
  } else {
    // There is nothing to fix, so show the best guide or ask a person.
    const guides = await searchGuides(ticket.organizationId, text);
    steps.push(makeSearchStep(guides, ""));
    const basic = writeBasicAnswer(guides, true);
    steps.push(makeAnswerStep(basic.answer, guides, basic.reason));
    answer = basic.answer;
  }

  const result: Result = {
    title: plan?.request?.title ?? FIX_LABELS[wish.kind].name,
    category: FIX_CATEGORIES[wish.kind],
    priority: ticket.priority,
    answer: answer,
    steps: steps,
  };
  await saveResult(ticket, result, addDurations(steps, startedAt));
}

// Returns null if the agent may use AI, or the reason why not.
async function getReasonWithoutAi(organizationId: string): Promise<string | null> {
  if (!isClaudeSetUp()) {
    return "The AI isn't connected yet.";
  }
  if (!(await isUnderSpendingLimit(organizationId))) {
    return "The monthly spending limit is reached.";
  }
  const rows = await db
    .select({ isDemo: organizations.isDemo })
    .from(organizations)
    .where(eq(organizations.id, organizationId));
  const isAllowed = rows[0].isDemo
    ? await isUnderLimit("ai:demo", DEMO_REPLIES_PER_DAY, ONE_DAY)
    : await isUnderLimit("ai:" + organizationId, COMPANY_REPLIES_PER_DAY, ONE_DAY);
  return isAllowed ? null : "The daily number of AI replies is used up.";
}

type History = { author: string; text: string; steps: string[] }[];

// Adds each finished step to "steps" right away. If Claude fails halfway, the
// steps before that are still known.
async function answerWithClaude(ticket: Ticket, history: History, steps: TimedStep[]): Promise<Result> {
  // JSON keeps the messages apart, so nobody can fake a message from the agent
  // by typing "agent: ..." in their own message.
  const conversation = JSON.stringify(history);

  const sorted = await sortTicket(ticket.organizationId, conversation);
  const { category, priority, searchWords } = sorted.answer;
  steps.push(makeSortingStep(category, priority, quoteAi(sorted.answer.reason), sorted.usage));

  const newestText = history[history.length - 1].text;
  const guides = await searchGuides(ticket.organizationId, searchWords + " " + newestText);
  steps.push(makeSearchStep(guides, shorten(searchWords)));

  const written = await writeAnswer(ticket.organizationId, conversation, guides, await getFixChoices(ticket));
  const reason = written.isAiReason ? quoteAi(written.reason) : written.reason;
  const sameFields = { title: sorted.answer.title.slice(0, 100) || ticket.title, category, priority, steps };

  // "kind" is only there when Claude asks for a fix.
  if ("kind" in written.answer) {
    const wish = written.answer;
    const answeredAt = Date.now();
    const plan = await planFix(ticket, wish, newestText);
    // Claude was done before the rules were checked, so its step ends there.
    steps.push({ ...makeChoiceStep(wish, plan !== null, reason, written.usage), finishedAt: answeredAt });
    if (plan) {
      steps.push(...plan.trail);
      return { ...sameFields, answer: plan };
    }
    const basic = writeBasicAnswer(guides, true);
    steps.push(makeAnswerStep(basic.answer, guides, basic.reason));
    return { ...sameFields, answer: basic.answer };
  }

  steps.push(makeAnswerStep(written.answer, guides, reason, written.usage));
  return { ...sameFields, answer: written.answer };
}

// Shows IT staff that these words come from the AI and not from our own rules.
function quoteAi(reason: string): string {
  return reason.trim() === "" ? "" : `The AI wrote: "${shorten(reason.trim())}"`;
}

// The AI is asked for one short sentence, but nothing forces it to listen.
function shorten(text: string): string {
  return text.length > MAX_REASON_LENGTH ? text.slice(0, MAX_REASON_LENGTH - 3).trimEnd() + "..." : text;
}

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
  const sorted = isFirstMessage
    ? guessCategory(newestText)
    : { category: ticket.category, reason: "A later message keeps the category of the ticket." };
  const steps = [makeSortingStep(sorted.category, ticket.priority, sorted.reason)];
  const sameFields = { title: ticket.title, category: sorted.category, priority: ticket.priority, steps: steps };

  const wish = await findFixInText(ticket.organizationId, newestText);
  const understoodAt = Date.now();
  const plan = wish && (await planFix(ticket, wish, newestText));
  steps.push({ ...makeBasicChoiceStep(wish, plan !== null), finishedAt: understoodAt });
  if (plan) {
    steps.push(...plan.trail);
    return { ...sameFields, answer: plan };
  }

  const guides = await searchGuides(ticket.organizationId, newestText);
  steps.push(makeSearchStep(guides, ""));
  const { answer, reason } = writeBasicAnswer(guides, isFirstMessage);
  steps.push(makeAnswerStep(answer, guides, reason));
  return { ...sameFields, answer: answer };
}

// ---------- Saving ----------

async function saveResult(ticket: Ticket, result: Result, steps: AgentStep[]) {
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
        const fixStartedAt = Date.now();
        await savePlannedFix(tx, plan, ticket.number);
        // The fix runs here, so its time belongs to the last step ("Unlocked the account").
        const lastStep = steps[steps.length - 1];
        lastStep.durationMs = (lastStep.durationMs ?? 0) + Date.now() - fixStartedAt;
      }
    }

    // If the reply was dropped, no fix ran. Then save only the steps that used AI,
    // because they cost money either way.
    await saveSteps(tx, ticket.id, messageId, changed.length > 0 ? steps : steps.filter((step) => step.usage));
  });
}
