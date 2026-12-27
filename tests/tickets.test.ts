import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { db, schema } from "@/db";
import type { Role } from "@/lib/roles";
import {
  addEmployeeMessage,
  addStaffReply,
  askForPerson,
  createTicket,
  getConversation,
  getQueue,
  getTicket,
  markSolved,
} from "@/lib/tickets";
import { addPerson, makeCompany } from "./helpers";

async function addViewer(organizationId: string, name: string, role: Role) {
  return { ...(await addPerson(organizationId, name, role)), role: role };
}

async function makeTeam() {
  const company = await makeCompany();
  return {
    organizationId: company.organizationId,
    maya: await addViewer(company.organizationId, "maya", "employee"),
    tomas: await addViewer(company.organizationId, "tomas", "employee"),
    sam: await addViewer(company.organizationId, "sam", "it_staff"),
  };
}

test("tickets made at the same moment get different numbers", async () => {
  const { maya } = await makeTeam();
  const made = await Promise.all([1, 2, 3, 4].map((i) => createTicket(maya, "Problem " + i)));
  expect(made.map((ticket) => ticket.number).sort()).toEqual([1001, 1002, 1003, 1004]);
});

test("employees open only their own tickets, and staff only those of their company", async () => {
  const { maya, tomas, sam } = await makeTeam();
  const other = await makeTeam();
  const { number } = await createTicket(maya, "My screen is black");

  expect(await getTicket(maya, number)).not.toBeNull();
  expect(await getTicket(sam, number)).not.toBeNull();
  expect(await getTicket(tomas, number)).toBeNull();
  expect(await getTicket(other.sam, number)).toBeNull();

  await expect(addEmployeeMessage(tomas, number, "hi")).rejects.toThrow("can't open it");
  await expect(askForPerson(tomas, number)).rejects.toThrow("can't open it");
  await expect(markSolved(other.sam, number)).rejects.toThrow("can't open it");
  await expect(addStaffReply(maya, number, "hi")).rejects.toThrow("Only IT staff");
});

test("the agent stays quiet once a person has the ticket", async () => {
  const { maya, sam } = await makeTeam();
  const { number } = await createTicket(maya, "My screen is black");
  await askForPerson(maya, number);
  await askForPerson(maya, number); // pressing twice changes nothing
  expect((await addEmployeeMessage(maya, number, "Hello?")).agentAnswers).toBe(false);
  await addStaffReply(sam, number, "I'm on my way.");

  const ticket = (await getTicket(maya, number))!;
  expect(ticket.status).toBe("with_staff");
  expect(ticket.handedOverAt).not.toBeNull();
  const conversation = await getConversation(ticket);
  expect(conversation.map((message) => message.author)).toEqual(["employee", "agent", "employee", "staff"]);
});

test("a second message has to wait until the agent has answered the first", async () => {
  const { maya } = await makeTeam();
  const ticket = await createTicket(maya, "My screen is black");
  await expect(addEmployeeMessage(maya, ticket.number, "And my mouse")).rejects.toThrow("Refresh the page");

  // If the agent never answered, the ticket isn't stuck forever.
  const longAgo = new Date(Date.now() - 5 * 60 * 1000);
  await db.update(schema.tickets).set({ updatedAt: longAgo }).where(eq(schema.tickets.id, ticket.id));
  expect((await addEmployeeMessage(maya, ticket.number, "And my mouse")).agentAnswers).toBe(true);
});

test("the queue filters tickets and puts urgent ones first", async () => {
  const { organizationId, maya } = await makeTeam();
  const table = schema.tickets;
  const change = async (id: string, values: Partial<typeof table.$inferInsert>) =>
    db.update(table).set(values).where(eq(table.id, id));

  const printer = await createTicket(maya, "Printer");
  const vpn = await createTicket(maya, "VPN");
  const done = await createTicket(maya, "Done");
  await change(printer.id, { category: "printer" });
  await change(vpn.id, { category: "network", priority: "urgent" });
  await markSolved(maya, done.number);

  const titles = async (filters: Parameters<typeof getQueue>[1]) =>
    (await getQueue(organizationId, filters)).map((ticket) => ticket.title);

  expect(await titles({ status: "open" })).toEqual(["VPN", "Printer"]);
  expect(await titles({ status: "solved" })).toEqual(["Done"]);
  expect(await titles({ status: "all" })).toHaveLength(3);
  expect(await titles({ status: "open", team: "Desktop" })).toEqual(["Printer"]);
  expect(await titles({ status: "open", team: "Desktop", category: "network" })).toEqual([]);
  expect(await titles({ status: "open", priority: "urgent" })).toEqual(["VPN"]);
});
