// Describes the steps of the agent in words. The employee sees the title and the
// detail. IT staff also see the reason and the facts, on the trace page.

import { makeStep, type TimedStep } from "@/lib/agent-message";
import type { FixWish } from "@/lib/fixes/plan-fix";
import { FIX_LABELS, type FixKind } from "@/lib/fixes/fix-options";
import type { FoundGuide } from "@/lib/guides";
import { type Category, CATEGORY_PHRASES, getTeam, type Priority, PRIORITY_LABELS } from "@/lib/ticket-options";
import type { Usage } from "./claude";
import type { Answer } from "./write-answer";

// ---------- Before the work starts ----------

export function makeReadingStep(messageCount: number): TimedStep {
  return makeStep({
    kind: "read",
    state: "done",
    title: "Read the ticket",
    detail: messageCount === 1 ? "1 message" : `${messageCount} messages`,
    isStaffOnly: true,
  });
}

// The ticket was opened by an AI app through MCP. The wish is only there when the app
// asked for one fix directly.
export function makeAppStep(appName: string, wish: FixWish | null): TimedStep {
  return makeStep({
    kind: "read",
    state: "done",
    title: "Got this from an AI app",
    detail: appName,
    reason: "The app used an access key, so it counts as the person who made the key, with the same rules.",
    facts: wish ? getWishFacts(wish) : [],
  });
}

// whyNoAi is null if the agent may use AI.
export function makeModeStep(whyNoAi: string | null): TimedStep {
  return makeStep({
    kind: "decide",
    state: "done",
    title: whyNoAi ? "Chose to work without AI" : "Chose to use AI",
    detail: whyNoAi ? "Basic mode looks for known words" : "Claude reads the ticket",
    reason: whyNoAi ?? "The AI is connected, and its limits are not reached.",
    isStaffOnly: true,
  });
}

// Claude couldn't help, so basic mode takes over.
export function makeAiProblemStep(reason: string, usage?: Usage): TimedStep {
  return makeStep({
    kind: "decide",
    state: "done",
    title: "Changed to basic mode",
    detail: "The AI steps above were not used",
    reason: reason,
    isStaffOnly: true,
    usage: usage,
  });
}

// ---------- Sorting and searching ----------

export function makeSortingStep(category: Category, priority: Priority, reason: string, usage?: Usage): TimedStep {
  return makeStep({
    kind: "decide",
    state: "done",
    title: "Sorted as " + CATEGORY_PHRASES[category],
    detail: `${PRIORITY_LABELS[priority]} priority, ${getTeam(category)} team`,
    reason: reason,
    usage: usage,
  });
}

// aiWords are the search words that the AI added. They are empty in basic mode.
export function makeSearchStep(guides: FoundGuide[], aiWords: string): TimedStep {
  const facts = [aiWords ? `Searched for: the newest message, and "${aiWords}"` : "Searched for: the newest message"];
  for (const guide of guides) {
    const words = guide.titleMatches === 1 ? "1 word matches" : `${guide.titleMatches} words match`;
    facts.push(`${guide.title}: ${words} its title or keywords`);
  }
  let detail = "Nothing matches these words";
  if (guides.length > 0) {
    detail = `Read ${guides.length} possible ${guides.length === 1 ? "guide" : "guides"}`;
  }
  return makeStep({ kind: "read", state: "done", title: "Searched the guides", detail: detail, facts: facts });
}

// ---------- Fixes ----------

const FIX_PHRASES: Record<FixKind, string> = {
  unlock_account: "Unlock an account",
  reset_password: "Reset a password",
  add_to_group: "Ask for access",
  clear_print_queue: "Clear a print queue",
};

// The names that the message mentions. An empty name was not mentioned.
function getWishFacts(wish: FixWish): string[] {
  const facts = ["Fix: " + FIX_LABELS[wish.kind].name];
  if (wish.personName) {
    facts.push("Person: " + wish.personName);
  }
  if (wish.groupName) {
    facts.push("Group: " + wish.groupName);
  }
  if (wish.printerName) {
    facts.push("Printer: " + wish.printerName);
  }
  return facts;
}

// With AI: Claude asked for a fix. isPossible is false if there was nothing to fix.
export function makeChoiceStep(wish: FixWish, isPossible: boolean, reason: string, usage: Usage): TimedStep {
  return makeStep({
    kind: "decide",
    state: "done",
    title: isPossible ? "Chose a fix" : "Checked for a quick fix",
    detail: isPossible ? FIX_PHRASES[wish.kind] : "Nothing to fix there",
    reason: reason,
    facts: getWishFacts(wish),
    usage: usage,
  });
}

// Without AI: the agent looked for the words that ask for a fix.
export function makeBasicChoiceStep(wish: FixWish | null, isPossible: boolean): TimedStep {
  let detail = "None of the four fixes";
  let reason = "The message has no words that ask for a fix.";
  if (wish) {
    detail = isPossible ? FIX_PHRASES[wish.kind] : "Nothing to fix there";
    reason = isPossible
      ? "The message has words that ask for this fix."
      : "The message has words that ask for this fix, but there is nothing here that it could change.";
  }
  return makeStep({
    kind: "decide",
    state: "done",
    title: "Looked for a quick fix",
    detail: detail,
    reason: reason,
    facts: wish ? getWishFacts(wish) : [],
    isStaffOnly: true,
  });
}

// ---------- The answer ----------

export function makeAnswerStep(answer: Answer, guides: FoundGuide[], reason: string, usage?: Usage): TimedStep {
  const sameFields = { reason: reason, usage: usage };
  if (answer.outcome === "answered") {
    const usedGuides = guides.filter((guide) => answer.guideIds.includes(guide.id));
    return makeStep({
      ...sameFields,
      kind: "decide",
      state: "done",
      title: "Found a guide that fits",
      detail: usedGuides.map((guide) => guide.title).join(", "),
    });
  }
  if (answer.outcome === "question") {
    return makeStep({
      ...sameFields,
      kind: "act",
      state: "waiting",
      title: "Asked a question",
      detail: "The reply helps to find the right guide",
    });
  }
  if (answer.outcome === "solved") {
    return makeStep({
      ...sameFields,
      kind: "act",
      state: "done",
      title: "Closed the ticket",
      detail: "The problem is gone",
    });
  }
  return makeStep({
    ...sameFields,
    kind: "act",
    state: "waiting",
    title: "Passed to IT staff",
    detail: "They can read this whole ticket",
  });
}
