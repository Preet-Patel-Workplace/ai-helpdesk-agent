// The fixed choices for a ticket: status, category, priority and kind of step, and the words
// shown for each one. Pages, the database and the agent all use these lists.

export const STATUSES = [
  "checking",
  "needs_reply",
  "answered",
  "waiting_approval",
  "fixed",
  "with_staff",
  "solved",
] as const;
export type Status = (typeof STATUSES)[number];

// Nobody has to do anything for these tickets anymore.
export const CLOSED_STATUSES: Status[] = ["fixed", "solved"];

export const STATUS_LABELS: Record<Status, string> = {
  checking: "Checking",
  needs_reply: "Needs a reply",
  answered: "Answer ready",
  waiting_approval: "Waiting for approval",
  fixed: "Fixed",
  with_staff: "With IT staff",
  solved: "Solved",
};

export const CATEGORIES = [
  "email",
  "account",
  "access",
  "printer",
  "network",
  "hardware",
  "software",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  email: "Email",
  account: "Account and password",
  access: "Access request",
  printer: "Printer",
  network: "Network and Wi-Fi",
  hardware: "Device",
  software: "Software",
  other: "Something else",
};

// Used in the sentence "Sorted as ...".
export const CATEGORY_PHRASES: Record<Category, string> = {
  email: "an email problem",
  account: "an account problem",
  access: "an access request",
  printer: "a printer problem",
  network: "a network problem",
  hardware: "a device problem",
  software: "a software problem",
  other: "a general question",
};

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

// ---------- Teams ----------

export const TEAMS = ["Desktop", "Accounts", "Network", "Service desk"] as const;
export type Team = (typeof TEAMS)[number];

// The team follows from the category, so it doesn't need its own database column.
const TEAM_OF_CATEGORY: Record<Category, Team> = {
  email: "Desktop",
  printer: "Desktop",
  hardware: "Desktop",
  software: "Desktop",
  account: "Accounts",
  access: "Accounts",
  network: "Network",
  other: "Service desk",
};

export function getTeam(category: Category): Team {
  return TEAM_OF_CATEGORY[category];
}

export function getCategoriesOfTeam(team: Team): Category[] {
  return CATEGORIES.filter((category) => TEAM_OF_CATEGORY[category] === team);
}

// ---------- Steps of the agent ----------

export const STEP_KINDS = ["read", "decide", "act", "person"] as const;
export type StepKind = (typeof STEP_KINDS)[number];

export const STEP_KIND_LABELS: Record<StepKind, string> = {
  read: "Read",
  decide: "Decided",
  act: "Did",
  person: "Person", // a person did this, not the agent
};

// ---------- Ticket numbers ----------

// Example: 1042 becomes "HD-1042".
export function formatTicketNumber(number: number): string {
  return "HD-" + number;
}

// Reads the number from an address like /tickets/1042. Anything else becomes 0,
// and no ticket has the number 0.
export function readTicketNumber(text: string): number {
  return /^\d{1,9}$/.test(text) ? Number(text) : 0;
}
