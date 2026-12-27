// The fixed choices for a fix: the four kinds and the states a request can have.

export const FIX_KINDS = ["unlock_account", "reset_password", "add_to_group", "clear_print_queue"] as const;
export type FixKind = (typeof FIX_KINDS)[number];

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
