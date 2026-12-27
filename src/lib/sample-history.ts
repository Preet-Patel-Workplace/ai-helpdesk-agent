// Finished tickets for a demo company, spread over the last eight weeks. The people
// and problems are made up, but the dashboard counts them like any other ticket.

import { type Database, schema } from "@/db";
import { AGENT_NAME } from "./agent-message";
import { ANSWER_MODEL, getCostMicros, SORTING_MODEL } from "./agent/claude";
import { SAMPLE_FACT } from "./sample-data";
import { addToTotal, getMonth } from "./spending";
import { type Category, CATEGORY_PHRASES, getTeam } from "./ticket-options";

const { agentSteps, messages, tickets } = schema;

type Problem = { title: string; category: Category; text: string; reply: string };

// These were solved by the agent.
const AGENT_PROBLEMS: Problem[] = [
  { title: "Locked out after wrong passwords", category: "account", text: "I typed my old password too often and now I am locked out.", reply: "Your account is unlocked. Wait one minute, then sign in with the usual password." },
  { title: "Outlook closes when it opens", category: "email", text: "Outlook closes a second after I open it.", reply: "This is often an add-in. Hold Ctrl while you open Outlook, then turn the add-ins off." },
  { title: "Print job is stuck", category: "printer", text: "My document has been waiting in the queue for ten minutes.", reply: "I removed the stuck jobs from the printer in your office. Print your document again." },
  { title: "Forgot my password", category: "account", text: "I came back from holiday and forgot my password.", reply: "I sent a link to choose a new password to your phone." },
  { title: "Wi-Fi drops in the meeting room", category: "network", text: "The Wi-Fi keeps disconnecting in the big meeting room.", reply: "Choose Forget on the SampleCo-Staff network, then connect again with your work account." },
  { title: "Emails stay in the Outbox", category: "email", text: "My emails are not going out since this morning.", reply: "Outlook is probably working offline. Open the Send / Receive tab and turn off Work Offline." },
  { title: "Account locked on my phone", category: "account", text: "My phone still had the old password and now my account is locked.", reply: "Your account is unlocked. Update the password on your phone too, or it will lock again." },
  { title: "Second screen stays black", category: "hardware", text: "My external screen shows no signal.", reply: "Unplug the cable at both ends, plug it in again, then press Windows and P and choose Extend." },
  { title: "Nobody hears me in Teams", category: "software", text: "My microphone doesn't work in Teams meetings.", reply: "Open Device settings in the meeting and choose your headset under Microphone." },
  { title: "VPN stops at Connecting", category: "network", text: "The VPN doesn't connect from home.", reply: "Restart your computer, open the VPN app and approve the message on your phone." },
];

// IT staff had to help with these.
const STAFF_PROBLEMS: Problem[] = [
  { title: "Access to the Sales drive", category: "access", text: "I need the Sales drive for a new project.", reply: "Your manager confirmed it, so you have access now. Sign out and in again." },
  { title: "Laptop battery is empty after an hour", category: "hardware", text: "My laptop battery lasts only one hour.", reply: "I have a new battery for you. Please bring the laptop to the IT desk." },
  { title: "New hire needs the HR folder", category: "access", text: "Our new colleague can't open the HR folder.", reply: "HR approved the request, and the access works now." },
  { title: "Licence for a drawing program", category: "software", text: "I need a drawing program that is not in the Company Portal.", reply: "The licence is ordered and installed on your laptop." },
];

const HISTORY_DAYS = 50;
const TICKET_COUNT = 64;
const LAST_NUMBER = 998; // the two other sample tickets are 999 and 1000

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Person = { userId: string; name: string };

export async function addSampleHistory(database: Database, organizationId: string, people: Person[]) {
  const now = Date.now();
  const ticketRows: (typeof tickets.$inferInsert & { id: string })[] = [];
  const messageRows: (typeof messages.$inferInsert)[] = [];
  const stepRows: (typeof agentSteps.$inferInsert)[] = [];
  let costThisMonth = 0;
  let staffCount = 0;

  for (let i = 0; i < TICKET_COUNT; i++) {
    // At first IT staff solve every second ticket, later only every fourth or fifth.
    const staffEvery = i < 20 ? 2 : i < 40 ? 4 : 5;
    const isStaff = i % staffEvery === 0;
    const problems = isStaff ? STAFF_PROBLEMS : AGENT_PROBLEMS;
    // Take the next problem of the list, and start again at the end.
    const problem = problems[isStaff ? staffCount % problems.length : (i - staffCount) % problems.length];
    if (isStaff) {
      staffCount++;
    }
    const person = people[i % people.length];

    // The oldest ticket is 50 days old, and the newest is about 12 hours old. The power
    // of 1.4 puts more tickets in the later weeks, like in a company that is growing.
    const age = HISTORY_DAYS * DAY * (1 - i / TICKET_COUNT) ** 1.4 + 12 * HOUR;
    const createdAt = new Date(now - age);
    const minutes = isStaff ? 60 + ((i * 53) % 400) : 3 + ((i * 5) % 14);
    const solvedAt = new Date(createdAt.getTime() + minutes * MINUTE);

    const ticketId = crypto.randomUUID();
    ticketRows.push({
      id: ticketId,
      organizationId: organizationId,
      number: LAST_NUMBER - TICKET_COUNT + 1 + i,
      employeeId: person.userId,
      title: problem.title,
      status: "solved",
      category: problem.category,
      handedOverAt: isStaff ? new Date(createdAt.getTime() + MINUTE) : null,
      solvedAt: solvedAt,
      createdAt: createdAt,
      updatedAt: solvedAt,
    });
    messageRows.push(
      { ticketId, author: "employee", authorName: person.name, text: problem.text, createdAt },
      {
        ticketId,
        author: "agent",
        authorName: AGENT_NAME,
        text: isStaff ? "IT staff have to help with this, so I passed your ticket to them." : problem.reply,
        createdAt: new Date(createdAt.getTime() + MINUTE),
      },
    );
    if (isStaff) {
      messageRows.push({ ticketId, author: "staff", authorName: "Alex Morgan", text: problem.reply, createdAt: solvedAt });
    }

    // Two calls to Claude, with sizes that are normal for a short ticket.
    const sortCost = getCostMicros(SORTING_MODEL, 900, 120);
    const answerCost = getCostMicros(ANSWER_MODEL, 1900 + (i % 5) * 100, 350);
    stepRows.push(
      {
        ticketId,
        state: "done",
        title: "Sorted as " + CATEGORY_PHRASES[problem.category],
        detail: `Normal priority, ${getTeam(problem.category)} team`,
        kind: "decide",
        reason: `The employee describes ${CATEGORY_PHRASES[problem.category]}, and can still work.`,
        facts: [SAMPLE_FACT],
        durationMs: 700 + ((i * 37) % 500),
        model: SORTING_MODEL,
        inputTokens: 900,
        outputTokens: 120,
        costMicros: sortCost,
        createdAt,
      },
      {
        ticketId,
        state: "done",
        title: isStaff ? "Passed to IT staff" : "Answered the employee",
        detail: isStaff ? "They can read this whole ticket" : "From the guides and the fixes",
        kind: "act",
        reason: isStaff
          ? "The agent isn't allowed to do this by itself, or no guide covers it."
          : "This is a known problem with a known solution.",
        durationMs: 2100 + ((i * 191) % 1900),
        model: ANSWER_MODEL,
        inputTokens: 1900 + (i % 5) * 100,
        outputTokens: 350,
        costMicros: answerCost,
        createdAt,
      },
    );
    if (getMonth(createdAt) === getMonth(new Date(now))) {
      costThisMonth += sortCost + answerCost;
    }
  }

  await database.insert(tickets).values(ticketRows);
  const savedMessages = await database
    .insert(messages)
    .values(messageRows)
    .returning({ id: messages.id, ticketId: messages.ticketId, author: messages.author });

  // The steps are shown under the agent's message, so they need its id.
  const agentMessageIds = new Map<string, number>();
  for (const message of savedMessages) {
    if (message.author === "agent") {
      agentMessageIds.set(message.ticketId, message.id);
    }
  }
  const linkedSteps = stepRows.map((step) => ({ ...step, messageId: agentMessageIds.get(step.ticketId) }));
  await database.insert(agentSteps).values(linkedSteps);
  await addToTotal(database, organizationId, getMonth(new Date(now)), costThisMonth);
}
