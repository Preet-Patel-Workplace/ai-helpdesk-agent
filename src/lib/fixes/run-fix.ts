// Runs one fix, and has the words that describe the result.

import { type Database, schema } from "@/db";
import { addToGroup, clearPrintQueue, sendResetLink, unlockAccount } from "./directory";
import type { FixKind } from "./fix-options";

export type FixRequest = typeof schema.fixRequests.$inferSelect;

// Call this only for a request that was just set to "done" or "approved" in the
// same transaction. That is what makes sure a fix never runs twice.
export async function runFix(tx: Database, request: Pick<FixRequest, "kind" | "targetUserId" | "groupId" | "printerId">) {
  if (request.kind === "unlock_account") {
    await unlockAccount(tx, request.targetUserId);
  } else if (request.kind === "reset_password") {
    await sendResetLink(tx, request.targetUserId);
  } else if (request.kind === "add_to_group" && request.groupId) {
    await addToGroup(tx, request.groupId, request.targetUserId);
  } else if (request.kind === "clear_print_queue" && request.printerId) {
    await clearPrintQueue(tx, request.printerId);
  } else {
    throw new Error("This fix has no group or printer: " + request.kind);
  }
}

// otherPerson is a name, or null when the employee asked for themselves. thing is
// the name of the group or printer.
export function getFixResult(kind: FixKind, otherPerson: string | null, thing: string) {
  switch (kind) {
    case "unlock_account":
      return {
        title: "Unlocked the account",
        reply: `${otherPerson ? `The account of ${otherPerson}` : "Your account"} is unlocked. Wait one minute, then sign in with the usual password.`,
      };
    case "reset_password":
      return {
        title: "Sent a reset link",
        reply: `I sent a link to choose a new password to ${otherPerson ? `the phone of ${otherPerson}` : "your phone"}. Nobody at IT can see the password.`,
      };
    case "add_to_group":
      return {
        title: `Added to ${thing}`,
        reply: `${otherPerson ? `${otherPerson} now has` : "You now have"} access to ${thing}. Sign out and in again to see it.`,
      };
    case "clear_print_queue":
      return {
        title: "Cleared the print queue",
        reply: `I removed the stuck jobs from ${thing}. Print your document again.`,
      };
  }
}
