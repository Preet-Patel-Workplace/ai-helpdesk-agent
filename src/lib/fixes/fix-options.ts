// The fixed choices for a fix: the four kinds, the rules an admin can choose, and
// the states a request can have.

export const FIX_KINDS = ["unlock_account", "reset_password", "add_to_group", "clear_print_queue"] as const;
export type FixKind = (typeof FIX_KINDS)[number];

// The name of each fix, and a short note for the "Fix rules" page.
export const FIX_LABELS: Record<FixKind, { name: string; note: string }> = {
  unlock_account: { name: "Unlock an account", note: "Only the employee's own account" },
  reset_password: { name: "Reset a password", note: "Only after a code from the employee's phone" },
  add_to_group: { name: "Add someone to a group", note: "High risk, so a person always decides" },
  clear_print_queue: { name: "Clear a print queue", note: "Only in the employee's own office" },
};

export const FIX_MODES = ["auto", "approval", "off"] as const;
export type FixMode = (typeof FIX_MODES)[number];

export const FIX_MODE_LABELS: Record<FixMode, string> = {
  auto: "Runs by itself",
  approval: "Needs approval",
  off: "Off",
};

// The choices for one kind of fix. The first one is used until an admin changes it.
// Giving access is too risky to run by itself, so that choice isn't offered.
export function getAllowedModes(kind: FixKind): FixMode[] {
  return kind === "add_to_group" ? ["approval", "off"] : ["auto", "approval", "off"];
}

export const FIX_STATUSES = [
  "needs_code", // the employee has to type the code from their phone
  "waiting", // IT staff have to approve or reject it
  "done", // it ran by itself
  "approved", // IT staff approved it, and it ran
  "rejected",
  "failed",
  "expired", // nobody decided in time
  "cancelled", // the ticket was solved before anyone decided
] as const;
export type FixStatus = (typeof FIX_STATUSES)[number];

export const FIX_STATUS_LABELS: Record<FixStatus, string> = {
  needs_code: "Waiting for the code",
  waiting: "Waiting for approval",
  done: "Done",
  approved: "Approved and done",
  rejected: "Rejected",
  failed: "Failed",
  expired: "Expired",
  cancelled: "Cancelled",
};
