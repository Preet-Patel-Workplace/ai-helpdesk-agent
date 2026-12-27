// The safety rules for fixes. These are plain "if" checks on purpose. The AI can
// ask for a fix, but only this code decides whether it may run.

import type { FixKind, FixMode } from "./fix-options";

// What we know about a fix before it runs. All of it comes from the database and
// the sign-in, never from what someone typed.
export type FixFacts = {
  kind: FixKind;
  mode: FixMode; // what the admin chose on the "Fix rules" page
  isForSelf: boolean;
  targetIsAdmin: boolean;
  hasWarningSigns: boolean;
  groupRisk: string; // only for "add_to_group"
};

// Returns the reasons why IT staff have to approve this fix. An empty list means
// that it can go ahead without approval.
export function getApprovalReasons(facts: FixFacts): string[] {
  const reasons: string[] = [];
  if (facts.mode === "approval" && facts.kind !== "add_to_group") {
    reasons.push("Your fix rules ask for approval");
  }
  if (facts.kind === "clear_print_queue") {
    return reasons; // low risk: nobody's account or access changes
  }

  if (facts.kind === "add_to_group") {
    reasons.push(facts.groupRisk); // giving access always needs approval
  }
  if (!facts.isForSelf) {
    reasons.push("The request is for another person");
  }
  if (facts.targetIsAdmin) {
    reasons.push("This is an admin account");
  }
  if (facts.hasWarningSigns) {
    reasons.push("There were unusual tries to sign in to this account");
  }
  return reasons;
}

// Checks who may decide. Returns the reason why not, or null if it is allowed.
// Without this rule, one IT staff member could give themselves any access.
export function getDecisionProblem(
  request: { requestedById: string; targetUserId: string },
  deciderId: string,
): string | null {
  if (request.requestedById === deciderId) {
    return "You asked for this, so someone else has to decide.";
  }
  if (request.targetUserId === deciderId) {
    return "This is about your own account, so someone else has to decide.";
  }
  return null;
}
