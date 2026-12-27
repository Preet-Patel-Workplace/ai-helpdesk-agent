// Tests the four fixes and their safety rules, in basic mode (without AI).

import { and, eq } from "drizzle-orm";
import { beforeAll, expect, test, vi } from "vitest";
import { db, schema } from "@/db";
import { runAgent } from "@/lib/agent/run-agent";
import { findFixInText } from "@/lib/agent/find-fix";
import { createDemoCompany, findDemoUserId } from "@/lib/demo";
import { getAccount, getPrinters } from "@/lib/fixes/directory";
import { checkResetCode, decideRequest, getRequests, getRequestsOfTicket } from "@/lib/fixes/requests";
import { changeFixMode, getFixMode } from "@/lib/fixes/fix-rules";
import { getApprovalReasons } from "@/lib/fixes/rules";
import { getHandover } from "@/lib/handover";
import type { Role } from "@/lib/roles";
import {
  addEmployeeMessage,
  addStaffReply,
  askForPerson,
  createTicket,
  getConversation,
  getTicket,
  markSolved,
  type Viewer,
} from "@/lib/tickets";

const { auditEvents, directoryAccounts, directoryGroupMembers, fixRequests, memberships } = schema;

beforeAll(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
});

// A sample company with Maya (employee), Sam (IT staff) and Alex (admin).
async function openCompany() {
  const organizationId = await createDemoCompany();
  const find = async (role: Role, name: string): Promise<Viewer> => ({
    organizationId,
    userId: (await findDemoUserId(organizationId, role))!,
    name,
    role,
  });
  return {
    organizationId,
    maya: await find("employee", "Maya Okafor"),
    sam: await find("it_staff", "Sam Rivera"),
    alex: await find("admin", "Alex Morgan"),
  };
}

// Sends a problem, lets the agent answer, and returns everything about the ticket.
async function report(viewer: Viewer, text: string) {
  const { number } = await createTicket(viewer, text);
  await runAgent((await getTicket(viewer, number))!);
  return look(viewer, number);
}

async function look(viewer: Viewer, number: number) {
  const ticket = (await getTicket(viewer, number))!;
  const conversation = await getConversation(ticket);
  const requests = await getRequestsOfTicket(ticket.id);
  return { number, ticket, conversation, requests, request: requests[0], reply: conversation.at(-1)! };
}

async function isMember(request: { groupId: string | null; targetUserId: string }) {
  const rows = await db
    .select()
    .from(directoryGroupMembers)
    .where(
      and(
        eq(directoryGroupMembers.groupId, request.groupId!),
        eq(directoryGroupMembers.userId, request.targetUserId),
      ),
    );
  return rows.length === 1;
}

async function getLog(organizationId: string) {
  const rows = await db.select().from(auditEvents).where(eq(auditEvents.organizationId, organizationId));
  return rows.map((row) => `${row.actorName}: ${row.summary}`);
}

// ---------- The rules ----------

test("the rules say which fixes need approval", () => {
  const own = { mode: "auto" as const, isForSelf: true, targetIsAdmin: false, hasWarningSigns: false, groupRisk: "Opens files" };
  expect(getApprovalReasons({ ...own, kind: "unlock_account" })).toEqual([]);
  expect(getApprovalReasons({ ...own, kind: "reset_password" })).toEqual([]);
  expect(getApprovalReasons({ ...own, kind: "clear_print_queue" })).toEqual([]);
  expect(getApprovalReasons({ ...own, kind: "add_to_group" })).toEqual(["Opens files"]);
  for (const kind of ["unlock_account", "reset_password"] as const) {
    expect(getApprovalReasons({ ...own, kind, isForSelf: false })).toHaveLength(1);
    expect(getApprovalReasons({ ...own, kind, targetIsAdmin: true })).toHaveLength(1);
    expect(getApprovalReasons({ ...own, kind, hasWarningSigns: true })).toHaveLength(1);
    expect(getApprovalReasons({ ...own, kind, mode: "approval" })).toHaveLength(1);
  }
  expect(getApprovalReasons({ ...own, kind: "clear_print_queue", mode: "approval" })).toHaveLength(1);
});

test.each([
  ["I am locked out of my account", "unlock_account"],
  ["Please unlock Tomas Ruiz", "unlock_account"],
  ["I forgot my password", "reset_password"],
  ["I need access to the Finance shared drive", "add_to_group"],
  ["Can you give me permission for HR?", "add_to_group"],
  ["My printer won’t print", "clear_print_queue"],
  ["Floor 2 printer", "clear_print_queue"],
  ["How do I change my password?", undefined],
  ["VPN does not connect", undefined],
  ["My Outlook keeps crashing", undefined],
  ["The printer has a paper jam", undefined],
  ["I have three access points at home", undefined],
])('"%s" is understood as %s', async (text, kind) => {
  const { organizationId } = await openCompany();
  expect((await findFixInText(organizationId, text))?.kind).toBe(kind);
});

// ---------- Fixes that run by themselves ----------

test("an employee's own account is unlocked right away, and logged", async () => {
  const { organizationId, maya } = await openCompany();
  const { ticket, request, reply } = await report(maya, "I am locked out of my account");
  expect(ticket.status).toBe("fixed");
  expect(request).toMatchObject({ kind: "unlock_account", status: "done", risk: "" });
  expect(reply.trail.map((step) => step.title)).toContain("Unlocked the account");
  expect((await getAccount(organizationId, maya.userId))!.isLocked).toBe(false);
  expect(await getLog(organizationId)).toContain("Helpdesk agent: Ran a fix: Unlock the account of Maya Okafor (HD-1001)");

  // A second time there is nothing to unlock.
  const second = await report(maya, "I am locked out of my account");
  expect(second.ticket.status).toBe("needs_reply");
  expect(second.requests).toEqual([]);
});

test("a stuck printer in the own office is cleared, but not one in another office", async () => {
  const { organizationId, maya } = await openCompany();
  const getJobs = async () => (await getPrinters(organizationId)).map((printer) => printer.stuckJobs);
  expect(await getJobs()).toEqual([0, 2, 1]); // floor 1, floor 2, warehouse

  const other = await report(maya, "The Warehouse printer is stuck");
  expect(other.ticket.status).toBe("with_staff");
  expect(await getJobs()).toEqual([0, 2, 1]);

  const own = await report(maya, "My printer won't print");
  expect(own.ticket.status).toBe("fixed");
  expect(own.reply.text).toContain("Floor 2 printer");
  expect(await getJobs()).toEqual([0, 0, 1]);

  // The queue is empty now, so the guide helps instead.
  const again = await report(maya, "My printer won't print");
  expect(again.ticket.status).toBe("answered");
  expect(again.reply.sources[0].title).toBe("Printer does not print");
});

// ---------- Approval ----------

test("a group request waits, gets approved, and runs once", async () => {
  const { organizationId, maya, sam, alex } = await openCompany();
  const { number, ticket, request } = await report(maya, "I need access to the Finance drive");
  expect(ticket.status).toBe("waiting_approval");
  expect(request).toMatchObject({ status: "waiting", risk: "Opens 1,280 shared files to read and edit" });
  expect(await isMember(request)).toBe(false);

  // While it waits, the agent stays quiet and a second request isn't made.
  expect((await addEmployeeMessage(maya, number, "Is it done?")).agentAnswers).toBe(false);
  expect((await report(maya, "I need access to the Finance drive")).requests).toEqual([]);

  // Two people press Approve at the same moment. Only one of them can win.
  const results = await Promise.allSettled([
    decideRequest(sam, request.id, true),
    decideRequest(alex, request.id, true),
  ]);
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);

  const after = await look(maya, number);
  expect(after.ticket.status).toBe("fixed");
  expect(after.request.status).toBe("approved");
  expect(after.conversation.filter((message) => message.text.includes("You now have access"))).toHaveLength(1);
  expect(await isMember(request)).toBe(true);
  expect((await getLog(organizationId)).filter((line) => line.includes("Approved: Add Maya Okafor"))).toHaveLength(1);
  await expect(decideRequest(sam, request.id, false)).rejects.toThrow("no longer waiting");
});

test("a rejected request changes nothing and goes to a person", async () => {
  const { maya, sam } = await openCompany();
  const { number, request } = await report(maya, "I need access to the HR drive");
  await decideRequest(sam, request.id, false);

  const after = await look(maya, number);
  expect(after.ticket.status).toBe("with_staff");
  expect(after.request).toMatchObject({ status: "rejected", decidedByName: "Sam Rivera" });
  expect(await isMember(request)).toBe(false);

  const handover = getHandover(after.ticket, after.conversation, after.requests);
  expect(handover.problem).toBe("I need access to the HR drive");
  expect(handover.tried).toEqual(["Add Maya Okafor to the HR drive group: rejected"]);
  expect(handover.nextStep).toContain("why the request was rejected");
});

test("nobody can approve their own request, or a request about themselves", async () => {
  const { sam, alex } = await openCompany();
  const own = await report(sam, "I need access to the Finance drive");
  await expect(decideRequest(sam, own.request.id, true)).rejects.toThrow("You asked for this");

  const aboutAlex = await report(sam, "Please reset the password of Alex Morgan");
  expect(aboutAlex.request.risk).toContain("another person");
  expect(aboutAlex.request.risk).toContain("admin account");
  await expect(decideRequest(alex, aboutAlex.request.id, true)).rejects.toThrow("your own account");
  expect(await isMember(own.request)).toBe(false);
});

test("an employee can't ask for another person's account", async () => {
  const { maya } = await openCompany();
  const { ticket, requests } = await report(maya, "Please unlock the account of Alex Morgan");
  expect(ticket.status).toBe("with_staff");
  expect(requests).toEqual([]);
});

test("an account with warning signs is not unlocked without approval", async () => {
  const { organizationId, maya } = await openCompany();
  await db.update(directoryAccounts).set({ hasWarningSigns: true }).where(eq(directoryAccounts.userId, maya.userId));
  const { ticket } = await report(maya, "I am locked out of my account");
  expect(ticket.status).toBe("waiting_approval");
  expect((await getAccount(organizationId, maya.userId))!.isLocked).toBe(true);
});

test("a request can't be approved from another company, or for someone whose access is off", async () => {
  const { maya, sam } = await openCompany();
  const other = await openCompany();
  const { request } = await report(maya, "I need access to the Finance drive");
  await expect(decideRequest(other.sam, request.id, true)).rejects.toThrow("no longer waiting");

  await db.update(memberships).set({ status: "off" }).where(eq(memberships.userId, maya.userId));
  await expect(decideRequest(sam, request.id, true)).rejects.toThrow("access is off");
  expect(await isMember(request)).toBe(false);
});

test("a request runs out after 24 hours", async () => {
  const { organizationId, maya, sam } = await openCompany();
  const { number, request } = await report(maya, "I need access to the Finance drive");
  await db
    .update(fixRequests)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(fixRequests.id, request.id));

  await expect(decideRequest(sam, request.id, true)).rejects.toThrow("no longer waiting");
  const after = await look(maya, number);
  expect(after.ticket.status).toBe("with_staff");
  expect(after.request.status).toBe("expired");
  expect(await isMember(request)).toBe(false);
  // The sample request from Tomas is still there.
  expect((await getRequests(organizationId, ["waiting"], 10)).map((row) => row.ticketNumber)).toEqual([999]);
});

test("solving a ticket cancels its request, and a person who took over keeps the ticket", async () => {
  const { maya, sam } = await openCompany();
  const first = await report(maya, "I need access to the Finance drive");
  await markSolved(maya, first.number);
  await expect(decideRequest(sam, first.request.id, true)).rejects.toThrow("no longer waiting");
  expect((await look(maya, first.number)).ticket.status).toBe("solved");

  const second = await report(maya, "I need access to the Sales drive");
  await addStaffReply(sam, second.number, "Let me check.");
  await decideRequest(sam, second.request.id, true);
  expect((await look(maya, second.number)).ticket.status).toBe("with_staff");
  expect(await isMember(second.request)).toBe(true);
});

// ---------- The code before a password reset ----------

async function getCode(viewer: Viewer) {
  const account = await getAccount(viewer.organizationId, viewer.userId);
  return /\d{6}/.exec(account!.phoneMessage)![0];
}

test("a password reset needs the code from the phone", async () => {
  const { organizationId, maya, sam } = await openCompany();
  const { number, ticket, request, conversation } = await report(maya, "I forgot my password");
  expect(ticket.status).toBe("needs_reply");
  expect(request.status).toBe("needs_code");

  // The code is only on the phone, never in the ticket or the request.
  const code = await getCode(maya);
  expect(JSON.stringify([conversation, request])).not.toContain(code);

  const wrongCode = code === "000000" ? "111111" : "000000";
  expect(await checkResetCode(maya, request.id, wrongCode)).toContain("2 tries left");
  expect(await checkResetCode(sam, request.id, code)).toContain("can't be used here");
  expect(await checkResetCode(maya, request.id, code)).toBeNull();

  const after = await look(maya, number);
  expect(after.ticket.status).toBe("fixed");
  const account = (await getAccount(organizationId, maya.userId))!;
  expect(account.isLocked).toBe(false);
  expect(account.phoneMessage).toContain("new password");
  expect(await checkResetCode(maya, request.id, code)).toContain("run out"); // works only once
});

test("three wrong codes stop the reset, even when they arrive together", async () => {
  const { organizationId, maya } = await openCompany();
  const { number, request } = await report(maya, "I forgot my password");
  const code = await getCode(maya);
  const wrongCode = code === "000000" ? "111111" : "000000";
  await Promise.all([1, 2, 3].map(() => checkResetCode(maya, request.id, wrongCode)));

  expect(await checkResetCode(maya, request.id, code)).toContain("run out");
  const after = await look(maya, number);
  expect(after.ticket.status).toBe("with_staff");
  expect(after.request.status).toBe("failed");
  expect((await getAccount(organizationId, maya.userId))!.isLocked).toBe(true);
});

test("an old code stops working after ten minutes, or when a new one is sent", async () => {
  const { maya } = await openCompany();
  const first = await report(maya, "I forgot my password");
  const firstCode = await getCode(maya);
  const second = await report(maya, "I forgot my password");
  expect(await checkResetCode(maya, first.request.id, firstCode)).toContain("run out");

  await db
    .update(fixRequests)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(fixRequests.id, second.request.id));
  expect(await checkResetCode(maya, second.request.id, await getCode(maya))).toContain("run out");
});

test("asking for many codes goes to a person", async () => {
  const { maya } = await openCompany();
  for (let i = 0; i < 5; i++) {
    expect((await report(maya, "I forgot my password")).ticket.status).toBe("needs_reply");
  }
  expect((await report(maya, "I forgot my password")).ticket.status).toBe("with_staff");
});

test("the button for a person still works on a waiting ticket", async () => {
  const { maya } = await openCompany();
  const { number } = await report(maya, "I need access to the Finance drive");
  await askForPerson(maya, number);
  expect((await look(maya, number)).ticket.status).toBe("with_staff");
});

// ---------- The rules that an admin can change ----------

test("a fix set to need approval waits, and runs after IT staff approve it", async () => {
  const { organizationId, maya, sam, alex } = await openCompany();
  await changeFixMode(alex, "clear_print_queue", "approval");
  const { number, ticket, request } = await report(maya, "The Floor 2 printer is stuck");
  expect(ticket.status).toBe("waiting_approval");
  expect(request).toMatchObject({ status: "waiting", risk: "Your fix rules ask for approval" });
  const getStuckJobs = async () =>
    (await getPrinters(organizationId)).find((printer) => printer.name === "Floor 2 printer")!.stuckJobs;
  expect(await getStuckJobs()).toBe(2);

  await decideRequest(sam, request.id, true);
  expect(await getStuckJobs()).toBe(0);
  expect((await look(maya, number)).reply.text).toContain("Floor 2 printer");
  expect(await getLog(organizationId)).toContain(
    'Alex Morgan: Changed the rule "Clear a print queue" to "Needs approval"',
  );
});

test("a fix that is turned off goes to IT staff, also when it was already waiting", async () => {
  const { organizationId, maya, sam, alex } = await openCompany();
  const waiting = await report(maya, "I need access to the Finance drive");
  await changeFixMode(alex, "add_to_group", "off");
  await expect(decideRequest(sam, waiting.request.id, true)).rejects.toThrow("turned off");
  expect(await isMember(waiting.request)).toBe(false);
  await decideRequest(sam, waiting.request.id, false); // rejecting still works

  await changeFixMode(alex, "unlock_account", "off");
  const { ticket, requests } = await report(maya, "I am locked out of my account");
  expect(ticket.status).toBe("with_staff");
  expect(requests).toEqual([]);
  expect((await getAccount(organizationId, maya.userId))!.isLocked).toBe(true);
});

test("a reset code stops working when the rule changes", async () => {
  const { organizationId, maya, alex } = await openCompany();
  const { request } = await report(maya, "I forgot my password");
  const code = /\d{6}/.exec((await getAccount(organizationId, maya.userId))!.phoneMessage)![0];
  await changeFixMode(alex, "reset_password", "approval");
  expect(await checkResetCode(maya, request.id, code)).toContain("rules for this fix have changed");
});

test("group changes can never be set to run by themselves", async () => {
  const { organizationId, alex } = await openCompany();
  expect(await changeFixMode(alex, "add_to_group", "auto")).toBe(false);
  // Even a wrong row in the database doesn't change that.
  await db.insert(schema.fixRules).values({ organizationId, kind: "add_to_group", mode: "auto" });
  expect(await getFixMode(organizationId, "add_to_group")).toBe("approval");
});

test("the rules of one company don't change another company", async () => {
  const first = await openCompany();
  const second = await openCompany();
  await changeFixMode(first.alex, "unlock_account", "off");
  expect(await getFixMode(second.organizationId, "unlock_account")).toBe("auto");
});
