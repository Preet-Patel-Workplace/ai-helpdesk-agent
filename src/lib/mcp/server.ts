// The MCP server. MCP is a standard way for AI apps to use tools from other programs.
// This file describes our tools: their names, what they do, and what an app has to
// fill in. The work itself is in tools.ts.

import { type CallToolResult, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import type { Caller } from "@/lib/access-keys";
import type { FixWish } from "@/lib/fixes/plan-fix";
import { MAX_MESSAGE_LENGTH } from "@/lib/tickets";
import { askForFix, checkTicket, openTicket, searchGuides, ToolError } from "./tools";

// The app shows this to its AI model before the model uses any tool.
const INSTRUCTIONS = `This is a company's IT helpdesk. Every request counts as the person who made the access key.
Some fixes run right away and others wait until IT staff approve them. Always tell the person the real status, and never say that something is fixed while it is waiting.`;

// ---------- What an app fills in ----------

function textField(maxLength: number, description: string) {
  return z
    .string()
    .trim()
    .min(1)
    .max(maxLength)
    .refine((text) => !text.includes("\0"), "This character is not allowed") // PostgreSQL can't store it
    .describe(description);
}

const reason = textField(300, "Why the person needs this, in their own words. IT staff read it.");
const personName = textField(80, "Full name of someone else. Leave it out for the person's own account.").optional();

// These hints tell the app what kind of tool it is. They are not a safety rule.
const READS = { readOnlyHint: true, openWorldHint: false };
const CHANGES = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

// ---------- The tools ----------

// Makes a server for one request, for the person behind the access key.
export function makeMcpServer(caller: Caller): McpServer {
  const server = new McpServer({ name: "helpdesk", version: "1.0.0" }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "search_guides",
    {
      title: "Search the guides",
      description: "Finds the company's own how-to guides for an IT problem.",
      inputSchema: z.object({ search_text: textField(300, "The problem in a few words, like: outlook crashes") }),
      annotations: READS,
    },
    ({ search_text }) => answer(() => searchGuides(caller, search_text)),
  );

  server.registerTool(
    "check_ticket",
    {
      title: "Check a ticket",
      description: "Shows the status and the newest reply of one of the person's own tickets.",
      inputSchema: z.object({ ticket_number: textField(20, "For example HD-1042") }),
      annotations: READS,
    },
    ({ ticket_number }) => answer(() => checkTicket(caller, ticket_number)),
  );

  server.registerTool(
    "open_ticket",
    {
      title: "Report a problem",
      description: "Opens a ticket for any IT problem. The helpdesk agent answers it or passes it to IT staff.",
      inputSchema: z.object({ problem: textField(MAX_MESSAGE_LENGTH, "What is wrong, in the person's own words") }),
      annotations: CHANGES,
    },
    ({ problem }) => answer(() => openTicket(caller, problem)),
  );

  // The four fixes. Each one opens a ticket, so everything is saved in one place.
  const nothingNamed = { personName: "", groupName: "", printerName: "" };
  const fix = (wish: FixWish, why: string) => answer(() => askForFix(caller, wish, why));

  server.registerTool(
    "unlock_account",
    {
      title: "Unlock an account",
      description:
        "Unlocks an account after too many wrong passwords. The person's own account is usually unlocked right away. Someone else's account needs approval.",
      inputSchema: z.object({ reason, person_name: personName }),
      annotations: CHANGES,
    },
    (input) => fix({ ...nothingNamed, kind: "unlock_account", personName: input.person_name ?? "" }, input.reason),
  );

  server.registerTool(
    "reset_password",
    {
      title: "Reset a password",
      description:
        "Starts a password reset. The person gets a code on their phone and has to type it on the helpdesk website. Never ask for the code.",
      inputSchema: z.object({ reason, person_name: personName }),
      annotations: CHANGES,
    },
    (input) => fix({ ...nothingNamed, kind: "reset_password", personName: input.person_name ?? "" }, input.reason),
  );

  server.registerTool(
    "add_to_group",
    {
      title: "Ask for access to a group",
      description: "Asks IT staff to add someone to a group, like a shared drive. It always waits for approval.",
      inputSchema: z.object({
        group_name: textField(80, "The name of the group, for example Finance drive"),
        reason,
        person_name: personName,
      }),
      annotations: CHANGES,
    },
    (input) =>
      fix(
        { ...nothingNamed, kind: "add_to_group", groupName: input.group_name, personName: input.person_name ?? "" },
        input.reason,
      ),
  );

  server.registerTool(
    "clear_print_queue",
    {
      title: "Clear a print queue",
      description: "Removes stuck print jobs from a printer in the person's own office.",
      inputSchema: z.object({
        reason,
        printer_name: textField(80, "The name of the printer. Leave it out if the person doesn't know it.").optional(),
      }),
      annotations: CHANGES,
    },
    (input) => fix({ ...nothingNamed, kind: "clear_print_queue", printerName: input.printer_name ?? "" }, input.reason),
  );

  return server;
}

// Runs a tool and packs its text the way MCP wants it.
async function answer(work: () => Promise<string>): Promise<CallToolResult> {
  try {
    return { content: [{ type: "text", text: await work() }] };
  } catch (error) {
    let message = "Something went wrong at the helpdesk. Check the person's tickets on the website before trying again.";
    if (error instanceof ToolError) {
      message = error.message;
    } else {
      // A real bug. Its text can hold database details, so it stays in our own log.
      console.error("An MCP tool failed", error);
    }
    return { content: [{ type: "text", text: message }], isError: true };
  }
}
