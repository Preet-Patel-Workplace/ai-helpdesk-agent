// The simulated accounts, groups and printers of a demo company. All made up.

import { type Database, schema } from "@/db";
import { addAgentMessage } from "./agent-message";
import { APPROVAL_HOURS } from "./fixes/plan-fix";
import { SAMPLE_FACT } from "./sample-data";

const { directoryAccounts, directoryGroupMembers, directoryGroups, fixRequests, messages, printers, tickets } = schema;

const SAMPLE_RISK = "Allows sign-in from outside the office";

const SAMPLE_GROUPS = [
  { name: "Finance drive", keyword: "finance", risk: "Opens 1,280 shared files to read and edit" },
  { name: "Sales drive", keyword: "sales", risk: "Opens 640 customer files to read and edit" },
  { name: "HR drive", keyword: "hr", risk: "Opens private files about staff" },
  { name: "VPN", keyword: "vpn", risk: SAMPLE_RISK },
];

const SAMPLE_PRINTERS = [
  { name: "Floor 1 printer", site: "Main office", stuckJobs: 0 },
  { name: "Floor 2 printer", site: "Main office", stuckJobs: 2 },
  { name: "Warehouse printer", site: "Warehouse", stuckJobs: 1 },
];

// userIds has the id of each sample person, like userIds.maya. Returns the id of
// the VPN group, which the sample request below needs.
export async function addSampleDirectory(
  database: Database,
  organizationId: string,
  userIds: Record<string, string>,
): Promise<string> {
  await database.insert(directoryAccounts).values([
    { userId: userIds.alex, site: "Main office" },
    { userId: userIds.sam, site: "Main office" },
    // Maya is locked out, so a visitor can try the unlock right away.
    { userId: userIds.maya, site: "Main office", isLocked: true, wrongPasswords: 5 },
    { userId: userIds.tomas, site: "Warehouse" },
  ]);
  await database.insert(printers).values(SAMPLE_PRINTERS.map((printer) => ({ organizationId, ...printer })));

  const groups = await database
    .insert(directoryGroups)
    .values(SAMPLE_GROUPS.map((group) => ({ organizationId, ...group })))
    .returning();
  const findId = (name: string) => groups.find((group) => group.name === name)!.id;
  await database.insert(directoryGroupMembers).values({ groupId: findId("Sales drive"), userId: userIds.tomas });
  return findId("VPN");
}

// A request that waits for IT staff, so the Approvals page isn't empty.
export async function addSampleApproval(
  database: Database,
  organizationId: string,
  employeeId: string,
  employeeName: string,
  vpnGroupId: string,
) {
  const text = "I need access to the VPN. I am travelling to a customer next week.";
  const newTickets = await database
    .insert(tickets)
    .values({
      organizationId: organizationId,
      number: 999,
      employeeId: employeeId,
      title: "VPN access for a customer visit",
      status: "waiting_approval",
      category: "access",
    })
    .returning();
  const ticketId = newTickets[0].id;

  await database
    .insert(messages)
    .values({ ticketId: ticketId, author: "employee", authorName: employeeName, text: text });
  await addAgentMessage(
    database,
    ticketId,
    "I sent your request to IT staff. You will see the answer here when they decide.",
    [
      {
        kind: "decide",
        state: "done",
        title: "Sorted as an access request",
        detail: "Normal priority, Accounts team",
        reason: 'The message contains "access".',
        facts: [SAMPLE_FACT],
      },
      {
        kind: "decide",
        state: "done",
        title: "Checked the access rules",
        detail: "VPN always needs approval",
        reason: SAMPLE_RISK + ".",
        facts: ["Fix rule: Needs approval", "Own account: yes", "Admin account: no", "Unusual tries to sign in: no"],
      },
      {
        kind: "act",
        state: "waiting",
        title: "Asked IT staff",
        detail: "Nothing changes until someone approves",
        reason: SAMPLE_RISK + ".",
      },
    ],
  );
  await database.insert(fixRequests).values({
    organizationId: organizationId,
    ticketId: ticketId,
    kind: "add_to_group",
    status: "waiting",
    title: `Add ${employeeName} to the VPN group`,
    reason: text,
    risk: SAMPLE_RISK,
    requestedById: employeeId,
    targetUserId: employeeId,
    groupId: vpnGroupId,
    expiresAt: new Date(Date.now() + APPROVAL_HOURS * 60 * 60 * 1000),
  });
}
