import { sql } from "drizzle-orm";
import { CATEGORIES, PRIORITIES, STATUSES } from "@/lib/ticket-options";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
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
    status: text({ enum: STATUSES }).notNull().default("checking"),
    category: text({ enum: CATEGORIES }).notNull().default("other"),
    priority: text({ enum: PRIORITIES }).notNull().default("normal"),
    /** Filled in when IT staff get the ticket. Empty means the agent handled it alone. */
    handedOverAt: when(),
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

/** What the agent did before each reply, and what it cost. */
export const agentSteps = pgTable(
  "agent_steps",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    ticketId: text()
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    /** Empty if the reply was thrown away, for example because a person took over. */
    messageId: integer().references(() => messages.id, { onDelete: "cascade" }),
    state: text({ enum: ["done", "waiting"] }).notNull(),
    title: text().notNull(),
    detail: text().notNull(),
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
