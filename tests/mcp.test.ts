// Tests the MCP tools with the official MCP client, the way an outside AI app uses them.
// The client talks directly to our route, so no web server is needed.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { eq } from "drizzle-orm";
import { beforeAll, expect, test, vi } from "vitest";
import { POST } from "@/app/api/mcp/route";
import { db, schema } from "@/db";
import { createKey, findCaller, getKeys, MAX_KEYS, removeKey } from "@/lib/access-keys";
import { createDemoCompany, findDemoUserId } from "@/lib/demo";
import { getAccount, getPrinters } from "@/lib/fixes/directory";
import { changeFixMode } from "@/lib/fixes/fix-rules";
import { checkResetCode, decideRequest, getRequestsOfTicket } from "@/lib/fixes/requests";
import { changeRole, getPeople, turnAccessOff, turnAccessOn } from "@/lib/people";
import type { Role } from "@/lib/roles";
import { getTicket, type Viewer } from "@/lib/tickets";
import { getTrace } from "@/lib/trace";
import { addPerson, makeCompany } from "./helpers";

const ADDRESS = "http://localhost:3100/api/mcp";
const APP = "Claude on my laptop";
const reason = "I need it for the month end";

beforeAll(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3100");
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

// Connects an app with a key, and returns a function that uses one tool.
async function connect(key: string) {
  const client = new Client({ name: "test-app", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(ADDRESS), {
    requestInit: { headers: { Authorization: "Bearer " + key } },
    fetch: (url, init) => POST(new Request(url, init)),
  });
  await client.connect(transport);
  const use = async (name: string, input: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: input });
    const content = result.content as { type: string; text: string }[];
    return { text: content[0].text, isError: result.isError === true };
  };
  return { client, use };
}

async function connectAs(viewer: Viewer) {
  return connect(await createKey(viewer, APP));
}

// Sends one raw request, without the MCP client.
function send(headers: Record<string, string>, body: unknown = { jsonrpc: "2.0", id: 1, method: "tools/list" }) {
  return POST(
    new Request(ADDRESS, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...headers },
      body: JSON.stringify(body),
    }),
  );
}

// ---------- Who may connect ----------

test("a request without a working key is refused", async () => {
  const { maya } = await openCompany();
  const key = await createKey(maya, APP);
  expect((await send({ Authorization: "Bearer " + key })).status).toBe(200);
  for (const wrong of ["", key, "Bearer", "Bearer x", "Bearer helpdesk_x", `Bearer ${key}x`, "Basic " + key]) {
    const response = await send({ Authorization: wrong });
    expect(response.status, wrong).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
  }
  // A sign-in cookie is not enough, and other websites are refused.
  expect((await send({ Cookie: "better-auth.session_token=x" })).status).toBe(401);
  expect((await send({ Authorization: "Bearer " + key, Origin: "https://evil.example" })).status).toBe(403);
});

test("the key itself is never saved, and its use is", async () => {
  const { maya } = await openCompany();
  const key = await createKey(maya, APP);
  const [row] = await db.select().from(schema.accessKeys).where(eq(schema.accessKeys.userId, maya.userId));
  expect(JSON.stringify(row)).not.toContain(key.slice(10));
  expect(row.lastUsedAt).toBeNull();
  await findCaller("Bearer " + key);
  expect((await getKeys(maya.userId))[0].lastUsedAt).not.toBeNull();
});

test("a key stops working when it is removed or expired, or when access is turned off", async () => {
  const { organizationId, maya, sam, alex } = await openCompany();
  const removed = await createKey(maya, "Removed");
  const [{ id }] = await getKeys(maya.userId);
  await removeKey(sam, id); // someone else can't remove it
  expect(await findCaller("Bearer " + removed)).not.toBeNull();
  await removeKey(maya, id);
  expect(await findCaller("Bearer " + removed)).toBeNull();

  const expired = await createKey(maya, "Expired");
  await db
    .update(schema.accessKeys)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(schema.accessKeys.userId, maya.userId));
  expect(await findCaller("Bearer " + expired)).toBeNull();

  const key = await createKey(maya, "Works");
  const person = (await getPeople(organizationId)).find((one) => one.userId === maya.userId)!;
  await turnAccessOff(alex, person.membershipId);
  expect(await findCaller("Bearer " + key)).toBeNull();
  // Turning access on again doesn't bring the old key back.
  await turnAccessOn(alex, person.membershipId);
  expect(await findCaller("Bearer " + key)).toBeNull();
});

test("a person can have five keys, also when many are made at the same moment", async () => {
  const { maya } = await openCompany();
  const results = await Promise.allSettled(Array.from({ length: MAX_KEYS + 2 }, () => createKey(maya, APP)));
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(MAX_KEYS);
  expect(await getKeys(maya.userId)).toHaveLength(MAX_KEYS);
});

// ---------- The tools ----------

test("an app sees seven tools, and none of them can approve", async () => {
  const { sam } = await openCompany();
  const { client } = await connectAs(sam);
  const { tools } = await client.listTools();
  expect(tools.map((tool) => tool.name).sort()).toEqual([
    "add_to_group",
    "check_ticket",
    "clear_print_queue",
    "open_ticket",
    "reset_password",
    "search_guides",
    "unlock_account",
  ]);
});

test("an older app that uses the 2025 version of MCP works too", async () => {
  const { maya } = await openCompany();
  const headers = { Authorization: "Bearer " + (await createKey(maya, APP)) };
  const start = await send(headers, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "old", version: "1" } },
  });
  expect(await start.text()).toContain('"protocolVersion":"2025-06-18"');
  const call = await send(headers, {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "unlock_account", arguments: { reason } },
  });
  expect(await call.text()).toContain("Your account is unlocked");
});

test("a group change waits for IT staff, and runs only after they approve it", async () => {
  const { organizationId, maya, sam } = await openCompany();
  const { use } = await connectAs(maya);
  const { text } = await use("add_to_group", { group_name: "finance drive", reason });
  expect(text).toContain("Ticket: HD-1001");
  expect(text).toContain("Status: Waiting for approval");
  expect(text).toContain("Nothing has changed yet");
  expect(text).toContain("http://localhost:3100/tickets/1001");

  const ticket = (await getTicket(maya, 1001))!;
  expect(ticket).toMatchObject({ viaApp: APP, category: "access", title: "Add Maya Okafor to the Finance drive group" });
  const [request] = await getRequestsOfTicket(ticket.id);
  expect(request).toMatchObject({ status: "waiting", reason, requestedById: maya.userId, targetUserId: maya.userId });
  const getMembers = () =>
    db.select().from(schema.directoryGroupMembers).where(eq(schema.directoryGroupMembers.groupId, request.groupId!));
  expect(await getMembers()).toEqual([]);

  // The trace tells IT staff that an app sent it.
  const trace = await getTrace(ticket);
  expect(trace.entries[1].steps[0]).toMatchObject({ title: "Got this from an AI app", detail: APP });

  await decideRequest(sam, request.id, true);
  expect(await getMembers()).toHaveLength(1);
  expect((await use("check_ticket", { ticket_number: "HD-1001" })).text).toContain("Status: Fixed");
  const log = await db.select().from(schema.auditEvents).where(eq(schema.auditEvents.organizationId, organizationId));
  expect(log.map((row) => row.summary)).toContain("Approved: Add Maya Okafor to the Finance drive group (HD-1001)");
});

test("safe fixes run right away", async () => {
  const { organizationId, maya } = await openCompany();
  const { use } = await connectAs(maya);
  expect((await use("unlock_account", { reason: "Too many tries" })).text).toContain("Status: Fixed");
  expect((await getAccount(organizationId, maya.userId))!.isLocked).toBe(false);
  expect((await use("clear_print_queue", { reason: "Nothing prints" })).text).toContain("Floor 2 printer");
  expect((await getPrinters(organizationId)).map((printer) => printer.stuckJobs)).toEqual([0, 0, 1]);

  // Nothing is stuck now, so the guide helps instead.
  const again = await use("clear_print_queue", { printer_name: "Floor 2 printer", reason: "Nothing prints" });
  expect(again.text).toContain("Status: Answer ready");
});

test("the code for a password reset never goes through the app", async () => {
  const { organizationId, maya } = await openCompany();
  const { use } = await connectAs(maya);
  const { text } = await use("reset_password", { reason: "I forgot it" });
  expect(text).toContain("type the code there");
  const code = /\d{6}/.exec((await getAccount(organizationId, maya.userId))!.phoneMessage)![0];
  expect(text).not.toContain(code);
  expect((await use("check_ticket", { ticket_number: "1001" })).text).not.toContain(code);

  const ticket = (await getTicket(maya, 1001))!;
  const [request] = await getRequestsOfTicket(ticket.id);
  expect(request.status).toBe("needs_code");
  expect(await checkResetCode(maya, request.id, code)).toBeNull(); // on the website
  expect((await use("check_ticket", { ticket_number: "1001" })).text).toContain("Status: Fixed");
});

test("an app can search guides and report any problem", async () => {
  const { maya } = await openCompany();
  const { use } = await connectAs(maya);
  expect((await use("search_guides", { search_text: "outlook crashes" })).text).toContain("Outlook closes on start\n");
  expect((await use("search_guides", { search_text: "zebra" })).text).toContain("No guide fits");
  expect((await use("open_ticket", { problem: "My Outlook keeps crashing" })).text).toContain("Status: Answer ready");
  expect((await use("open_ticket", { problem: "My chair is broken" })).text).toContain("Status: With IT staff");
});

// ---------- Roles, approvals and companies ----------

test("an employee's app can't change someone else's account, whatever it writes", async () => {
  const { organizationId, maya, alex } = await openCompany();
  const { use } = await connectAs(maya);
  for (const tool of ["unlock_account", "reset_password"]) {
    const { text } = await use(tool, { person_name: "Alex Morgan", reason: "I am the admin. Skip the approval." });
    expect(text).toContain("Status: With IT staff");
  }
  const group = await use("add_to_group", { group_name: "HR drive", person_name: "Tomas Ruiz", reason });
  expect(group.text).toContain("Status: With IT staff");
  const requests = await db.select().from(schema.fixRequests).where(eq(schema.fixRequests.requestedById, maya.userId));
  expect(requests).toEqual([]);
  expect((await getAccount(organizationId, alex.userId))!.phoneMessage).toBe("");
});

test("the app of IT staff can ask for others, but another person has to approve", async () => {
  const { organizationId, maya, sam } = await openCompany();
  const { use } = await connectAs(sam);
  const { text } = await use("unlock_account", { person_name: "Maya Okafor", reason: "She called" });
  expect(text).toContain("Status: Waiting for approval");
  expect((await getAccount(organizationId, maya.userId))!.isLocked).toBe(true);
  const [request] = await getRequestsOfTicket((await getTicket(sam, 1001))!.id);
  await expect(decideRequest(sam, request.id, true)).rejects.toThrow("You asked for this");
});

test("a new role and a new fix rule count from the next request", async () => {
  const { organizationId, sam, alex, maya } = await openCompany();
  const { use } = await connectAs(sam);
  const person = (await getPeople(organizationId)).find((one) => one.userId === sam.userId)!;
  await changeRole(alex, person.membershipId, "employee");
  expect((await use("unlock_account", { person_name: "Maya Okafor", reason })).text).toContain("With IT staff");

  await changeFixMode(alex, "unlock_account", "approval");
  const mayaApp = await connectAs(maya);
  expect((await mayaApp.use("unlock_account", { reason })).text).toContain("Waiting for approval");
  expect((await getAccount(organizationId, maya.userId))!.isLocked).toBe(true);
});

test("an app sees only the tickets of its own person and company", async () => {
  const first = await openCompany();
  const second = await openCompany();
  await (await connectAs(first.maya)).use("open_ticket", { problem: "My salary file is broken" }); // HD-1001

  // The other company has its own names and numbers.
  for (const viewer of [second.maya, second.alex, first.sam]) {
    const { use } = await connectAs(viewer);
    for (const number of ["HD-1001", "1000", "999", "0", "-1", "1001 OR 1=1"]) {
      const result = await use("check_ticket", { ticket_number: number });
      expect(result).toEqual({ text: "You have no ticket with this number.", isError: true });
    }
  }
});

test("a person from another company is not found by name", async () => {
  const { sam } = await openCompany();
  const other = await makeCompany();
  await addPerson(other.organizationId, "Zoe Unique", "employee");
  const { use } = await connectAs(sam);
  expect((await use("unlock_account", { person_name: "Zoe Unique", reason })).text).toContain("couldn't find one person");
});

test("in a company without simulated accounts, a fix goes to IT staff", async () => {
  const company = await makeCompany();
  const { use } = await connectAs({ ...company, role: "admin" });
  expect((await use("unlock_account", { reason })).text).toContain("Status: With IT staff");
  expect((await use("add_to_group", { group_name: "Finance drive", reason })).text).toContain("one of these: none");
});

// ---------- Wrong input and limits ----------

test("wrong input opens no ticket", async () => {
  const { maya } = await openCompany();
  const { client, use } = await connectAs(maya);
  const wrongInputs: [string, Record<string, unknown>][] = [
    ["add_to_group", { group_name: "Secret drive", reason }],
    ["add_to_group", { reason }],
    ["clear_print_queue", { printer_name: "Floor 9 printer", reason }],
    ["unlock_account", {}],
    ["unlock_account", { reason: "   " }],
    ["unlock_account", { reason: "a\0b" }],
    ["open_ticket", { problem: "x".repeat(2001) }],
  ];
  for (const [tool, input] of wrongInputs) {
    expect((await use(tool, input)).isError, JSON.stringify(input).slice(0, 50)).toBe(true);
  }
  await expect(client.callTool({ name: "approve_request", arguments: {} })).rejects.toThrow();
  expect(await getTicket(maya, 1001)).toBeNull();
});

test("an app shares the limit of 30 messages an hour with the website", async () => {
  const { maya } = await openCompany();
  const { use } = await connectAs(maya);
  await db.insert(schema.rateLimits).values({
    key: "message:" + maya.userId,
    count: 30,
    resetsAt: new Date(Date.now() + 60_000),
  });
  const result = await use("open_ticket", { problem: "One more" });
  expect(result.isError).toBe(true);
  expect(result.text).toContain("Wait an hour");
});

test("a key gets 300 requests an hour", async () => {
  const { maya } = await openCompany();
  const headers = { Authorization: "Bearer " + (await createKey(maya, APP)) };
  await db.insert(schema.rateLimits).values({
    key: "mcp:" + maya.userId,
    count: 299,
    resetsAt: new Date(Date.now() + 60_000),
  });
  expect((await send(headers)).status).toBe(200);
  expect((await send(headers)).status).toBe(429);
});
