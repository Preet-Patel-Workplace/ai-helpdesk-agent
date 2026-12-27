// Tests the agent without paying for real AI calls. A small web server on this
// computer pretends to be Claude and gives the answers that each test prepares.

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { db, schema } from "@/db";
import { getCostMicros } from "@/lib/agent/claude";
import { runAgent } from "@/lib/agent/run-agent";
import { addSampleGuides } from "@/lib/sample-data";
import { addEmployeeMessage, askForPerson, createTicket, getConversation, getTicket } from "@/lib/tickets";
import { addPerson, makeCompany } from "./helpers";

type FakeAnswer = {
  json?: object;
  stopReason?: string;
  errorStatus?: number;
  doFirst?: () => Promise<void>; // something that happens while the app waits for this answer
};

let answers: FakeAnswer[] = []; // used one after another
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let requests: any[] = []; // what the app sent

const server = createServer((request, response) => {
  let body = "";
  request.on("data", (part) => (body += part));
  request.on("end", async () => {
    requests.push(JSON.parse(body));
    const answer = answers.shift() ?? { errorStatus: 400 };
    await answer.doFirst?.();
    response.setHeader("content-type", "application/json");
    if (answer.errorStatus) {
      response.statusCode = answer.errorStatus;
      response.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "test" } }));
      return;
    }
    response.end(
      JSON.stringify({
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: "test",
        content: [{ type: "text", text: JSON.stringify(answer.json) }],
        stop_reason: answer.stopReason ?? "end_turn",
        usage: { input_tokens: 1000, output_tokens: 100 },
      }),
    );
  });
});

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
});
afterAll(() => {
  vi.unstubAllEnvs();
  server.close();
});
beforeEach(() => {
  answers = [];
  requests = [];
});

const SORTED = {
  title: "Outlook crashes on opening",
  category: "email",
  priority: "high",
  searchWords: "outlook crash freeze open",
};

async function makeEmployee() {
  const company = await makeCompany();
  await addSampleGuides(db, company.organizationId);
  const maya = await addPerson(company.organizationId, "maya", "employee");
  return { ...maya, role: "employee" as const };
}

async function getResult(maya: Awaited<ReturnType<typeof makeEmployee>>, number: number) {
  const ticket = (await getTicket(maya, number))!;
  const conversation = await getConversation(ticket);
  return { ticket, reply: conversation[conversation.length - 1], length: conversation.length };
}

test("Claude sorts the ticket and answers with a linked guide", async () => {
  const maya = await makeEmployee();
  answers = [
    { json: SORTED },
    { json: { outcome: "answered", reply: "It is often an add-in.", steps: ["Hold Ctrl."], guideNumbers: [1] } },
  ];
  const { number } = await createTicket(maya, "It keeps closing by itself");
  await runAgent((await getTicket(maya, number))!);

  const { ticket, reply } = await getResult(maya, number);
  expect(ticket).toMatchObject({ title: SORTED.title, category: "email", priority: "high", status: "answered" });
  expect(ticket.handedOverAt).toBeNull();
  expect(reply.steps).toEqual(["Hold Ctrl."]);
  expect(reply.sources.map((source) => source.title)).toEqual(["Outlook closes on start"]);
  expect(reply.trail.map((step) => step.title)).toEqual([
    "Sorted as an email problem",
    "Searched the guides",
    "Found a guide that fits",
  ]);

  // The right models were used, and their cost was saved.
  expect(requests.map((request) => request.model)).toEqual(["claude-haiku-5-5", "claude-sonnet-5-6"]);
  expect(requests[1].messages[0].content).toContain("Hold Ctrl and open Outlook");
  expect(reply.trail.map((step) => step.costMicros)).toEqual([150, 0, 3000]);
  expect(getCostMicros("claude-sonnet-5-6", 1_000_000, 0)).toBe(2_000_000); // $2
});

test.each([
  ["no source", []],
  ["a guide that doesn't exist", [99]],
])("an answer with %s goes to a person instead", async (name, guideNumbers) => {
  const maya = await makeEmployee();
  answers = [
    { json: SORTED },
    { json: { outcome: "answered", reply: "Call 555-0100.", steps: ["Made up"], guideNumbers } },
  ];
  const { number } = await createTicket(maya, "Outlook crashes");
  await runAgent((await getTicket(maya, number))!);

  const { ticket, reply } = await getResult(maya, number);
  expect(ticket.status).toBe("with_staff");
  expect(ticket.handedOverAt).not.toBeNull();
  expect(reply.text).not.toContain("555-0100");
  expect(reply.steps).toEqual([]);
});

test("the agent can ask a question, and closes the ticket when the problem is gone", async () => {
  const maya = await makeEmployee();
  answers = [
    { json: SORTED },
    { json: { outcome: "question", reply: "Which program?", steps: [], guideNumbers: [] } },
    { json: SORTED },
    { json: { outcome: "solved", reply: "Good to hear.", steps: [], guideNumbers: [] } },
  ];
  const { number } = await createTicket(maya, "It is broken");
  await runAgent((await getTicket(maya, number))!);
  expect((await getResult(maya, number)).ticket.status).toBe("needs_reply");

  const saved = await addEmployeeMessage(maya, number, "Never mind, it works again");
  await runAgent(saved.ticket);
  const { ticket } = await getResult(maya, number);
  expect(ticket.status).toBe("solved");
  expect(ticket.solvedAt).not.toBeNull();
  expect(requests[3].messages[0].content).toContain("Which program?"); // it sees the whole conversation
});

test.each([
  ["an error", [{ errorStatus: 400 }]],
  ["a refusal", [{ json: SORTED }, { json: {}, stopReason: "refusal" }]],
  ["an answer in the wrong format", [{ json: { title: "x" } }]],
])("when Claude gives %s, the best guide is shown instead", async (name, prepared) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const maya = await makeEmployee();
  answers = prepared;
  const { number } = await createTicket(maya, "My Outlook keeps crashing");
  await runAgent((await getTicket(maya, number))!);

  const { ticket, reply } = await getResult(maya, number);
  expect(ticket.status).toBe("answered");
  expect(reply.sources[0].title).toBe("Outlook closes on start");
});

test("if a person takes over while the agent is working, the agent's reply is dropped", async () => {
  const maya = await makeEmployee();
  const ticket = await createTicket(maya, "Outlook crashes");
  answers = [
    { json: SORTED },
    {
      json: { outcome: "answered", reply: "Too late", steps: [], guideNumbers: [1] },
      doFirst: () => askForPerson(maya, ticket.number),
    },
  ];
  await runAgent(ticket);

  const result = await getResult(maya, ticket.number);
  expect(result.ticket.status).toBe("with_staff");
  expect(result.length).toBe(2);
  // The cost of the unused answer is still saved.
  const steps = await db.select().from(schema.agentSteps).where(eq(schema.agentSteps.ticketId, ticket.id));
  expect(steps.reduce((total, step) => total + step.costMicros, 0)).toBe(3150);
});

test("without a key, clear problems get a guide and other ones go to a person", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  const maya = await makeEmployee();

  const clear = await createTicket(maya, "My Outlook keeps crashing");
  await runAgent(clear);
  expect((await getResult(maya, clear.number)).ticket).toMatchObject({ status: "answered", category: "email" });

  const unclear = await createTicket(maya, "The hinge of my laptop is broken");
  await runAgent(unclear);
  expect((await getResult(maya, unclear.number)).ticket).toMatchObject({ status: "with_staff", category: "hardware" });

  // A follow-up needs someone who understands it.
  const saved = await addEmployeeMessage(maya, clear.number, "I did that, Outlook still crashes");
  await runAgent(saved.ticket);
  expect((await getResult(maya, clear.number)).ticket.status).toBe("with_staff");

  expect(requests).toEqual([]);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
});
