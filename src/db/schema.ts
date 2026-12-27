import { sql } from "drizzle-orm";
import { FIX_KINDS, FIX_MODES, FIX_STATUSES } from "@/lib/fixes/fix-options";
import { CATEGORIES, PRIORITIES, STATUSES, STEP_KINDS } from "@/lib/ticket-options";
import {
  bigint,
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const when = () => timestamp({ withTimezone: true });

export const roleEnum = pgEnum("role", ["employee", "it_staff", "admin"]);
export const memberStatusEnum = pgEnum("member_status", ["invited", "active", "off"]);

export const organizations = pgTable(
  "organizations",
  {
    id: id(),
    name: text().notNull(),
    /** A throwaway sample company created for one demo visitor. */
    isDemo: boolean().notNull().default(false),
    /** The first ticket of a company gets the number after this one. */
    lastTicketNumber: integer().notNull().default(1000),
    /** The most that the AI may cost in one month, in US dollars. 0 turns the AI off. */
    aiLimitDollars: integer().notNull().default(5),
    createdAt: when().notNull().defaultNow(),
  },
  (t) => [index("organizations_demo_idx").on(t.createdAt).where(sql`${t.isDemo}`)],
);

// users, sessions, accounts and verifications belong to Better Auth.
export const users = pgTable("users", {
  id: id(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt: when().notNull().defaultNow(),
  updatedAt: when().notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    token: text().notNull().unique(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: when().notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: when().notNull().defaultNow(),
    updatedAt: when().notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: when(),
    refreshTokenExpiresAt: when(),
    scope: text(),
    password: text(),
    createdAt: when().notNull().defaultNow(),
    updatedAt: when().notNull().defaultNow(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: when().notNull(),
    createdAt: when().notNull().defaultNow(),
    updatedAt: when().notNull().defaultNow(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const memberships = pgTable(
  "memberships",
  {
    id: id(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: roleEnum().notNull().default("employee"),
    status: memberStatusEnum().notNull().default("invited"),
    department: text(),
    invitedAt: when().notNull().defaultNow(),
  },
  (t) => [
    // One person belongs to one company for now.
    uniqueIndex("memberships_user_idx").on(t.userId),
    index("memberships_organization_idx").on(t.organizationId),
  ],
);

/** A key lets an AI app act for one person through MCP. See lib/access-keys.ts. */
export const accessKeys = pgTable(
  "access_keys",
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The name of the app, chosen by the person, like "Claude on my laptop". */
    name: text().notNull(),
    /** The key itself is never saved, only this scrambled version. */
    keyHash: text().notNull().unique(),
    expiresAt: when().notNull(),
    lastUsedAt: when(),
    createdAt: when().notNull().defaultNow(),
  },
  (t) => [index("access_keys_user_idx").on(t.userId)],
);

/** Permanent record of who did what. A database trigger blocks edits and deletes. */
export const auditEvents = pgTable(
  "audit_events",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    // Not a foreign key: the record has to outlive the person's account.
    actorId: text(),
    actorName: text().notNull(),
    action: text().notNull(),
    summary: text().notNull(),
    createdAt: when().notNull().defaultNow(),
  },
  (t) => [index("audit_events_organization_idx").on(t.organizationId, t.createdAt)],
);

export const rateLimits = pgTable("rate_limits", {
  key: text().primaryKey(),
  count: integer().notNull(),
  resetsAt: when().notNull(),
});

// ---------- Guides: the how-to articles the agent answers from ----------

export const guides = pgTable(
  "guides",
  {
    id: id(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    title: text().notNull(),
    description: text().notNull(),
    steps: text().array().notNull(),
    /** Other words people use for this problem. They help the search. */
    keywords: text().notNull().default(""),
    /** A retired guide is kept, because old tickets link to it, but the agent stops using it. */
    isRetired: boolean().notNull().default(false),
    updatedAt: when().notNull().defaultNow(),
  },
  (t) => [index("guides_organization_idx").on(t.organizationId)],
);

// ---------- Tickets ----------

export const tickets = pgTable(
  "tickets",
  {
    id: id(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** Shown as HD-1001. Each company counts from 1001. */
    number: integer().notNull(),
    employeeId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text().notNull(),
    /** The name of the AI app that opened this ticket. Empty if the person did it here. */
    viaApp: text().notNull().default(""),
    status: text({ enum: STATUSES }).notNull().default("checking"),
    category: text({ enum: CATEGORIES }).notNull().default("other"),
    priority: text({ enum: PRIORITIES }).notNull().default("normal"),
    /** Filled in when IT staff get the ticket. Empty means the agent handled it alone. */
    handedOverAt: when(),
    /** Written by the AI for the IT staff member who takes over. Empty in basic mode. */
    staffSummary: text().notNull().default(""),
    staffNextStep: text().notNull().default(""),
    solvedAt: when(),
    createdAt: when().notNull().defaultNow(),
    updatedAt: when().notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tickets_number_idx").on(t.organizationId, t.number),
    index("tickets_employee_idx").on(t.employeeId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    // A counting number, so sorting by id gives the order of the conversation.
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    ticketId: text()
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    author: text({ enum: ["employee", "agent", "staff"] }).notNull(),
    authorName: text().notNull(),
    text: text().notNull(),
    /** Numbered instructions under the text. Only the agent uses this. */
    steps: text().array().notNull().default([]),
    /** The guides this answer comes from. */
    guideIds: text().array().notNull().default([]),
    createdAt: when().notNull().defaultNow(),
  },
  (t) => [index("messages_ticket_idx").on(t.ticketId)],
);

/** What the agent did before each reply, and what it cost. The trace page shows all of it. */
export const agentSteps = pgTable(
  "agent_steps",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    ticketId: text()
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    /** Empty if the reply was thrown away, for example because a person took over. Also
     *  empty for a person's action without a message, like "Marked as solved". */
    messageId: integer().references(() => messages.id, { onDelete: "cascade" }),
    state: text({ enum: ["done", "waiting"] }).notNull(),
    title: text().notNull(),
    detail: text().notNull(),
    /** Empty only for steps that were saved before the trace page existed. */
    kind: text({ enum: STEP_KINDS }),
    /** Why the agent did this. This and the facts are only for IT staff. */
    reason: text().notNull().default(""),
    /** What the agent looked at, like "Wrong passwords: 5". */
    facts: text().array().notNull().default([]),
    /** The employee doesn't see this step at all. */
    isStaffOnly: boolean().notNull().default(false),
    /** How long the step took. Empty if it wasn't measured. */
    durationMs: integer(),
    /** The next four are only filled in when the step used an AI model. */
    model: text(),
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    /** In millionths of a US dollar, because one step costs less than a cent. */
    costMicros: integer().notNull().default(0),
    createdAt: when().notNull().defaultNow(),
  },
  (t) => [index("agent_steps_ticket_idx").on(t.ticketId)],
);

/** What the AI cost in each month. Kept apart from the tickets, so the total stays right
 *  when the sample company of a demo visitor is deleted. */
export const aiSpending = pgTable(
  "ai_spending",
  {
    /** A company id, or "demo" for all demo visitors together. */
    payer: text().notNull(),
    /** For example "2026-12". */
    month: text().notNull(),
    costMicros: bigint({ mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.payer, t.month] })],
);

// ---------- The simulated company: the accounts, groups and printers that fixes change ----------
// Nothing here is a real account. A real company would connect its own system
// instead, such as Microsoft Entra ID.

export const directoryAccounts = pgTable("directory_accounts", {
  // The same person as in the users table.
  userId: text()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** The office where this person works. */
  site: text().notNull(),
  isLocked: boolean().notNull().default(false),
  wrongPasswords: integer().notNull().default(0),
  /** For example, someone tried to sign in from another country. */
  hasWarningSigns: boolean().notNull().default(false),
  /** The newest text message on this person's simulated phone. */
  phoneMessage: text().notNull().default(""),
});

export const directoryGroups = pgTable(
  "directory_groups",
  {
    id: id(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** Basic mode looks for this word in a message, like "finance". */
    keyword: text().notNull(),
    /** What a member can do. Shown to the person who approves. */
    risk: text().notNull(),
  },
  (t) => [index("directory_groups_organization_idx").on(t.organizationId)],
);

export const directoryGroupMembers = pgTable(
  "directory_group_members",
  {
    groupId: text()
      .notNull()
      .references(() => directoryGroups.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] })],
);

export const printers = pgTable(
  "printers",
  {
    id: id(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    site: text().notNull(),
    stuckJobs: integer().notNull().default(0),
  },
  (t) => [index("printers_organization_idx").on(t.organizationId)],
);

/** What the admin chose for each kind of fix. A fix without a row here uses the
 *  normal rule from lib/fixes/fix-options.ts. */
export const fixRules = pgTable(
  "fix_rules",
  {
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    kind: text({ enum: FIX_KINDS }).notNull(),
    mode: text({ enum: FIX_MODES }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.kind] })],
);

/** Every fix that the agent ran or asked for, with the decision. */
export const fixRequests = pgTable(
  "fix_requests",
  {
    id: id(),
    organizationId: text()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    ticketId: text()
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    kind: text({ enum: FIX_KINDS }).notNull(),
    status: text({ enum: FIX_STATUSES }).notNull(),
    /** For example "Add Maya Okafor to the Finance drive group". */
    title: text().notNull(),
    /** What the employee wrote, in their own words. */
    reason: text().notNull(),
    /** Why a person has to decide. Empty for fixes that run by themselves. */
    risk: text().notNull().default(""),
    requestedById: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The person whose account or access changes. */
    targetUserId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Only one of these two is filled in, and only for some kinds of fix.
    groupId: text().references(() => directoryGroups.id, { onDelete: "cascade" }),
    printerId: text().references(() => printers.id, { onDelete: "cascade" }),
    /** The next two are for the identity check before a password reset. */
    codeHash: text(),
    codeTries: integer().notNull().default(0),
    /** After this time nobody can approve it, or use its code. */
    expiresAt: when(),
    decidedByName: text(),
    decidedAt: when(),
    createdAt: when().notNull().defaultNow(),
  },
  (t) => [
    index("fix_requests_organization_idx").on(t.organizationId, t.status),
    index("fix_requests_ticket_idx").on(t.ticketId),
  ],
);
