// Checks a fix that the agent wants, and plans what happens: run it, ask for a
// code, ask IT staff, or don't do it. Nothing is changed in this file.

import { and, eq } from "drizzle-orm";
import { randomInt, randomUUID } from "node:crypto";
import { db, schema } from "@/db";
import { type AgentStep, makeStep, type TimedStep } from "@/lib/agent-message";
import { isUnderLimit } from "@/lib/rate-limit";
import { hasRole, ROLE_LABELS } from "@/lib/roles";
import type { Ticket } from "@/lib/tickets";
import { type Account, findAccountByName, getAccount, getGroups, getPrinters, isInGroup } from "./directory";
import { FIX_MODE_LABELS, type FixKind, type FixMode } from "./fix-options";
import { getFixMode } from "./fix-rules";
import { type FixFacts, getApprovalReasons } from "./rules";
import { getFixResult } from "./run-fix";
import { hashCode } from "./reset-code";

const { fixRequests } = schema;

export const APPROVAL_HOURS = 24;
export const CODE_MINUTES = 10;
const CODES_PER_HOUR = 5;
const MAX_REASON_LENGTH = 300;

// What the agent asks for. The names are only text at this point. An empty name
// means that the employee didn't mention one.
export type FixWish = {
  kind: FixKind;
  personName: string; // empty: the employee's own account
  groupName: string;
  printerName: string;
};

type NewRequest = typeof fixRequests.$inferInsert;

export type FixPlan = {
  outcome: "fixed" | "waiting" | "question" | "person";
  reply: string;
  trail: TimedStep[];
  request?: NewRequest; // saved with the reply
  code?: string; // sent to the employee's phone
};

// Returns null if there is nothing to fix here. Then the agent uses a guide.
export async function planFix(ticket: Ticket, wish: FixWish, reason: string): Promise<FixPlan | null> {
  // The employee comes from the ticket, which comes from their sign-in. Writing
  // "I am the boss" in a message changes nothing.
  const employee = await getAccount(ticket.organizationId, ticket.employeeId);
  if (!employee) {
    return null;
  }

  const mode = await getFixMode(ticket.organizationId, wish.kind);
  if (mode === "off") {
    return passToPerson("I'm not allowed to do this fix here, so I'm passing your ticket to IT staff.", {
      kind: "read",
      state: "done",
      title: "Checked the fix rules",
      detail: "This fix is turned off",
      reason: "An admin turned this fix off on the Fix rules page.",
    });
  }
  if (wish.kind === "clear_print_queue") {
    return planPrintQueue(ticket, employee, wish.printerName, reason, mode);
  }

  // Whose account is it about?
  const askedBy = `Asked by: ${employee.name} (${ROLE_LABELS[employee.role]})`;
  let target = employee;
  const isForSelf = wish.personName === "" || wish.personName.toLowerCase() === employee.name.toLowerCase();
  if (!isForSelf) {
    if (!hasRole(employee.role, "it_staff")) {
      return passToPerson("I can only change your own account, so I'm passing your ticket to IT staff.", {
        kind: "read",
        state: "done",
        title: "Checked whose account it is",
        detail: "The request is for another person",
        reason: "Only IT staff can ask for a fix on someone else's account.",
        facts: [`Asked for: ${wish.personName}`, askedBy],
      });
    }
    const found = await findAccountByName(ticket.organizationId, wish.personName);
    if (!found) {
      return passToPerson(`I couldn't find one person named ${wish.personName}, so I'm passing this to IT staff.`, {
        kind: "read",
        state: "done",
        title: "Looked for the account",
        detail: "No clear match",
        reason: "The name has to fit exactly one account with access.",
        facts: [`Asked for: ${wish.personName}`, askedBy],
      });
    }
    target = found;
  }

  const request = {
    id: randomUUID(),
    organizationId: ticket.organizationId,
    ticketId: ticket.id,
    kind: wish.kind,
    reason: shorten(reason),
    requestedById: employee.userId,
    targetUserId: target.userId,
  };
  const ownerStep = makeStep({
    kind: "read",
    state: "done",
    title: isForSelf ? "Confirmed that it is your own account" : "Found the account of " + target.name,
    detail: isForSelf ? "From your sign-in" : "Your role can ask for other people",
    reason: "Who is asking comes from the sign-in, never from the text of a message.",
    facts: [`Account: ${target.name}`, askedBy],
  });

  if (wish.kind === "unlock_account") {
    return planUnlock(request, target, isForSelf, ownerStep, mode);
  }
  if (wish.kind === "reset_password") {
    return planReset(request, target, isForSelf, ownerStep, mode);
  }
  return planGroup(request, target, isForSelf, wish.groupName, mode);
}

// The parts of a request that are the same for every fix about a person.
type BaseRequest = Omit<NewRequest, "title" | "status"> & { id: string };

// ---------- Unlock an account ----------

async function planUnlock(
  base: BaseRequest,
  target: Account,
  isForSelf: boolean,
  ownerStep: TimedStep,
  mode: FixMode,
): Promise<FixPlan> {
  const checkStep = makeStep({
    kind: "read",
    state: "done",
    title: "Checked the lock",
    detail: target.isLocked
      ? `${target.wrongPasswords} wrong passwords, ${target.hasWarningSigns ? "and unusual tries to sign in" : "no other warning signs"}`
      : "The account is open",
    facts: [
      `Locked: ${yesOrNo(target.isLocked)}`,
      `Wrong passwords: ${target.wrongPasswords}`,
      `Unusual tries to sign in: ${yesOrNo(target.hasWarningSigns)}`,
    ],
  });
  if (!target.isLocked) {
    const whose = isForSelf ? "Your account" : `The account of ${target.name}`;
    return {
      outcome: "question",
      reply: `${whose} isn't locked, so there is nothing to unlock. If the password is forgotten, write "reset my password". If something else is wrong, tell me what you see on the screen.`,
      trail: [ownerStep, checkStep],
    };
  }

  const request = { ...base, title: `Unlock the account of ${target.name}` };
  const facts: FixFacts = {
    kind: "unlock_account",
    mode: mode,
    isForSelf: isForSelf,
    targetIsAdmin: target.role === "admin",
    hasWarningSigns: target.hasWarningSigns,
    groupRisk: "",
  };
  const reasons = getApprovalReasons(facts);
  const rulesStep = makeRulesStep(facts, reasons);
  if (reasons.length > 0) {
    return askForApproval(request, reasons, [ownerStep, checkStep, rulesStep]);
  }
  return runNow(request, isForSelf ? null : target.name, "", [ownerStep, checkStep, rulesStep]);
}

// ---------- Reset a password ----------

async function planReset(
  base: BaseRequest,
  target: Account,
  isForSelf: boolean,
  ownerStep: TimedStep,
  mode: FixMode,
): Promise<FixPlan> {
  const request = { ...base, title: `Reset the password of ${target.name}` };
  const facts: FixFacts = {
    kind: "reset_password",
    mode: mode,
    isForSelf: isForSelf,
    targetIsAdmin: target.role === "admin",
    hasWarningSigns: target.hasWarningSigns,
    groupRisk: "",
  };
  const reasons = getApprovalReasons(facts);
  const rulesStep = makeRulesStep(facts, reasons);
  if (reasons.length > 0) {
    return askForApproval(request, reasons, [ownerStep, rulesStep]);
  }

  // Someone could keep asking for new codes and guess each time, so there is a limit.
  if (!(await isUnderLimit("reset-code:" + target.userId, CODES_PER_HOUR, 60))) {
    return passToPerson("You have asked for a lot of codes, so I'm passing your ticket to IT staff.", {
      kind: "read",
      state: "done",
      title: "Counted the codes",
      detail: "Too many in one hour",
      reason: `One account can get ${CODES_PER_HOUR} codes an hour, so that nobody can keep guessing.`,
      facts: ownerStep.facts,
    });
  }
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  return {
    outcome: "question",
    reply: `I sent a six-digit code to the phone we have on file for you. Type it below within ${CODE_MINUTES} minutes, so I know it's really you.`,
    trail: [
      ownerStep,
      rulesStep,
      makeStep({
        kind: "act",
        state: "waiting",
        title: "Sent a code to your phone",
        detail: "Nothing changes until you type it",
        reason: "A sign-in alone is not enough for a new password. Someone else could be at the computer.",
      }),
    ],
    request: {
      ...request,
      status: "needs_code",
      codeHash: hashCode(base.id, code),
      expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000),
    },
    code: code,
  };
}

// ---------- Add someone to a group ----------

async function planGroup(
  base: BaseRequest,
  target: Account,
  isForSelf: boolean,
  groupName: string,
  mode: FixMode,
): Promise<FixPlan> {
  const groups = await getGroups(base.organizationId);
  const group = groups.find((one) => one.name.toLowerCase() === groupName.toLowerCase());
  if (!group) {
    return {
      outcome: "question",
      reply: `Which access do you need? I can ask for these: ${groups.map((one) => one.name).join(", ")}.`,
      trail: [
        makeStep({
          kind: "act",
          state: "waiting",
          title: "Asked a question",
          detail: "The group isn't clear yet",
          reason: "The message names no group, or one that doesn't exist.",
        }),
      ],
    };
  }

  const whoHas = isForSelf ? "You already have" : `${target.name} already has`;
  if (await isInGroup(group.id, target.userId)) {
    return {
      outcome: "question",
      reply: `${whoHas} access to ${group.name}. Sign out and in again. If it still doesn't work, tell me what you see.`,
      trail: [
        makeStep({
          kind: "read",
          state: "done",
          title: "Checked the group",
          detail: "Already a member",
          reason: "There is nothing to change when the person already has access.",
          facts: [`Group: ${group.name}`, `Person: ${target.name}`],
        }),
      ],
    };
  }

  const sameRequests = await db
    .select({ id: fixRequests.id })
    .from(fixRequests)
    .where(
      and(
        eq(fixRequests.targetUserId, target.userId),
        eq(fixRequests.groupId, group.id),
        eq(fixRequests.status, "waiting"),
      ),
    );
  if (sameRequests.length > 0) {
    return {
      outcome: "question",
      reply: `A request for ${group.name} is already waiting for IT staff, so I didn't send a second one. Look under My tickets for the answer.`,
      trail: [
        makeStep({
          kind: "read",
          state: "done",
          title: "Checked open requests",
          detail: "The same request is already waiting",
          reason: "IT staff only have to decide about it once.",
          facts: [`Group: ${group.name}`, `Person: ${target.name}`],
        }),
      ],
    };
  }

  const request = { ...base, groupId: group.id, title: `Add ${target.name} to the ${group.name} group` };
  const facts: FixFacts = {
    kind: "add_to_group",
    mode: mode,
    isForSelf: isForSelf,
    targetIsAdmin: target.role === "admin",
    hasWarningSigns: target.hasWarningSigns,
    groupRisk: group.risk,
  };
  const reasons = getApprovalReasons(facts);
  const rulesStep = makeRulesStep(facts, reasons);
  return askForApproval(request, reasons, [
    // The employee sees this one too, with other words.
    {
      ...rulesStep,
      title: "Checked the access rules",
      detail: `${group.name} always needs approval`,
      isStaffOnly: false,
    },
  ]);
}

// ---------- Clear a print queue ----------

async function planPrintQueue(
  ticket: Ticket,
  employee: Account,
  printerName: string,
  reason: string,
  mode: FixMode,
): Promise<FixPlan | null> {
  const printers = await getPrinters(ticket.organizationId);
  let printer = printers.find((one) => one.name.toLowerCase() === printerName.toLowerCase());

  if (!printer) {
    // No printer was named. If only one printer in this office is stuck, it is that one.
    const stuck = printers.filter((one) => one.site === employee.site && one.stuckJobs > 0);
    if (stuck.length > 1) {
      return {
        outcome: "question",
        reply: `Which printer is it? These have stuck jobs: ${stuck.map((one) => one.name).join(", ")}.`,
        trail: [
          makeStep({
            kind: "act",
            state: "waiting",
            title: "Asked a question",
            detail: "More than one printer is stuck",
            reason: "The agent only clears a queue when it is sure which printer it is.",
            facts: stuck.map((one) => `${one.name}: ${one.stuckJobs} stuck`),
          }),
        ],
      };
    }
    printer = stuck[0];
  }
  if (!printer || (printer.site === employee.site && printer.stuckJobs === 0)) {
    return null; // the queue is fine, so the problem is something else
  }
  if (printer.site !== employee.site) {
    return passToPerson(`${printer.name} is in another office, so I'm passing your ticket to IT staff.`, {
      kind: "read",
      state: "done",
      title: "Checked the printer",
      detail: `It is at ${printer.site}, and you work at ${employee.site}`,
      reason: "The agent can only clear a printer in the employee's own office.",
      facts: [`Printer: ${printer.name}`, `Stuck jobs: ${printer.stuckJobs}`],
    });
  }

  const jobs = printer.stuckJobs === 1 ? "1 stuck job" : `${printer.stuckJobs} stuck jobs`;
  const request = {
    id: randomUUID(),
    organizationId: ticket.organizationId,
    ticketId: ticket.id,
    kind: "clear_print_queue" as const,
    title: `Clear the print queue of ${printer.name}`,
    reason: shorten(reason),
    requestedById: employee.userId,
    targetUserId: employee.userId,
    printerId: printer.id,
  };
  const checkStep = makeStep({
    kind: "read",
    state: "done",
    title: `Checked ${printer.name}`,
    detail: `${jobs}, in your own office`,
    facts: [`Printer office: ${printer.site}`, `Employee office: ${employee.site}`],
  });
  const facts: FixFacts = {
    kind: "clear_print_queue",
    mode: mode,
    isForSelf: true,
    targetIsAdmin: false,
    hasWarningSigns: false,
    groupRisk: "",
  };
  const reasons = getApprovalReasons(facts);
  const rulesStep = makeRulesStep(facts, reasons);
  if (reasons.length > 0) {
    return askForApproval(request, reasons, [checkStep, rulesStep]);
  }
  return runNow(request, null, printer.name, [checkStep, rulesStep]);
}

// ---------- The rules, as a step ----------

function yesOrNo(value: boolean): string {
  return value ? "yes" : "no";
}

function makeRulesStep(facts: FixFacts, reasons: string[]): TimedStep {
  const lines = [`Fix rule: ${FIX_MODE_LABELS[facts.mode]}`];
  if (facts.kind !== "clear_print_queue") {
    // A print queue is nobody's account, so these don't matter there.
    lines.push(
      `Own account: ${yesOrNo(facts.isForSelf)}`,
      `Admin account: ${yesOrNo(facts.targetIsAdmin)}`,
      `Unusual tries to sign in: ${yesOrNo(facts.hasWarningSigns)}`,
    );
  }
  return makeStep({
    kind: "decide",
    state: "done",
    title: "Checked the fix rules",
    detail: reasons.length > 0 ? "A person has to approve this" : "No approval needed",
    reason: explain(reasons),
    facts: lines,
    isStaffOnly: true,
  });
}

function explain(reasons: string[]): string {
  return reasons.length > 0 ? reasons.join(". ") + "." : "None of the rules asks for approval.";
}

// ---------- The possible endings ----------

function runNow(
  request: Omit<NewRequest, "status">,
  otherPerson: string | null,
  thing: string,
  trail: TimedStep[],
): FixPlan {
  const result = getFixResult(request.kind, otherPerson, thing);
  return {
    outcome: "fixed",
    reply: result.reply,
    trail: [
      ...trail,
      makeStep({
        kind: "act",
        state: "done",
        title: result.title,
        detail: "Low-risk fix, runs without approval",
        reason: explain([]),
      }),
    ],
    request: { ...request, status: "done" },
  };
}

function askForApproval(request: Omit<NewRequest, "status">, reasons: string[], trail: TimedStep[]): FixPlan {
  return {
    outcome: "waiting",
    reply: "I sent your request to IT staff. You will see the answer here when they decide.",
    trail: [
      ...trail,
      makeStep({
        kind: "act",
        state: "waiting",
        title: "Asked IT staff",
        detail: "Nothing changes until someone approves",
        reason: explain(reasons),
      }),
    ],
    request: {
      ...request,
      status: "waiting",
      risk: reasons.join(". "),
      expiresAt: new Date(Date.now() + APPROVAL_HOURS * 60 * 60 * 1000),
    },
  };
}

function passToPerson(reply: string, step: AgentStep): FixPlan {
  return {
    outcome: "person",
    reply: reply + " They will reply here.",
    trail: [
      makeStep(step),
      makeStep({
        kind: "act",
        state: "waiting",
        title: "Passed to IT staff",
        detail: "They can read this whole ticket",
        reason: step.reason,
      }),
    ],
  };
}

function shorten(text: string): string {
  return text.length > MAX_REASON_LENGTH ? text.slice(0, MAX_REASON_LENGTH - 3).trimEnd() + "..." : text;
}
