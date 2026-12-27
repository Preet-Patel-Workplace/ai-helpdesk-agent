import { sql } from "drizzle-orm";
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
