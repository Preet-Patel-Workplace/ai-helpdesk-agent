# AI IT helpdesk agent

[![Tests](https://github.com/Preet-Patel-Workplace/ai-helpdesk-agent/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/Preet-Patel-Workplace/ai-helpdesk-agent/actions/workflows/tests.yml)

**An automation project.** It automates the everyday work of an IT helpdesk: sorting
tickets, answering common questions, running safe fixes, and handing the rest to a person.

**Live demo: [helpdesk-ai.preet-patel.dev](https://helpdesk-ai.preet-patel.dev)** (no account needed)

![A ticket that says "I am locked out of my account". The agent sorted it, checked the account, and unlocked it.](docs/images/fixed-ticket.png)

> **Where the project stands:** the app is built and live, but the real AI is not switched
> on yet. The demo runs in *basic mode*, which matches known words and phrases instead of
> using AI. The code that calls Claude is written and tested against a stand-in server. It
> has not run with the real Claude yet, so there are no accuracy results to show. A test
> with 100 sample tickets comes next.

## Try it in two minutes

1. Open the [demo](https://helpdesk-ai.preet-patel.dev) and choose **Try as an employee**.
2. Send **I am locked out of my account**. The agent checks the account and unlocks it.
3. Choose **Report a problem** and send **I need access to the Finance drive**. This time
   the agent stops and asks IT staff.
4. Under **See the demo as**, choose **IT staff** and approve the request.
5. Open the ticket from the **Queue**, then **See every step of the agent, and why**.

Every visitor gets their own made-up company, which is deleted after a day.

## How a ticket moves

```mermaid
flowchart TD
    chat(["Employee writes<br/>in the chat"]) --> sort["Agent sorts<br/>the ticket"]
    app(["Another AI app<br/>asks for a fix (MCP)"]) --> rules
    sort -- "a guide fits" --> answer["Answer with a link<br/>to the guide"]
    sort -- "nothing fits" --> person["IT staff take over<br/>with a handover"]
    sort -- "a fix fits" --> rules{{"Safety rules in<br/>ordinary code"}}

    rules -- "low risk" --> fix["The fix runs"]
    rules -- "password reset" --> code["Employee types<br/>a code from the phone"]
    rules -- "risky" --> approve["IT staff<br/>decide"]
    rules -- "not allowed" --> person

    code --> fix
    approve -- "approve" --> fix
    approve -- "reject" --> person

    classDef good fill:#c6f54f,stroke:#0f7a63,color:#0b2b26
    classDef human fill:#ffe6bf,stroke:#b8741a,color:#4a2c00
    classDef guard fill:#0b2b26,stroke:#c6f54f,color:#ffffff
    class answer,fix good
    class person,approve,code human
    class rules guard
```

Green is work the automation finishes, and orange is where a person is needed. The agent
can also ask a short question when something is unclear, and another AI app can report a
problem in words, just like in the chat. Every step is saved with its reason.

**The main idea: the AI can ask for a fix, but it can't run one.** Ordinary `if` checks in
[`src/lib/fixes/rules.ts`](src/lib/fixes/rules.ts) decide what happens. They look at the
sign-in and the database, not at the text of the message, so a message that tricks the AI
doesn't change who you are or what you may do.

## What it does

| | |
| --- | --- |
| **Answers from guides** | Every answer links to the company guide it came from. With AI, an answer without a source is thrown away and a person gets the ticket. |
| **Four fixes** | Unlock an account, clear a print queue, reset a password, add someone to a group. |
| **Approvals** | Risky requests wait for IT staff. Nobody can approve their own request. |
| **Trace** | IT staff see what the agent read, decided and did, with the reason, time and cost of each step. |
| **Dashboard and admin panel** | Numbers for the last eight weeks, people and roles, fix rules, a monthly AI spending limit and an activity log. |
| **MCP** | Other AI apps, such as Claude Code, can use the helpdesk under the same rules. |

| Approvals | Trace |
| --- | --- |
| ![Two requests that wait for IT staff, each with the reason, why it needs approval, and buttons to approve or reject.](docs/images/approvals.png) | ![The steps of the agent for one ticket, each with a reason and the time it took.](docs/images/trace.png) |

**What is simulated:** the fixes change made-up accounts, groups and printers, never a real
system. The dashboard starts with 64 made-up tickets, so its numbers are examples and not
results.

## Technologies

| Part | Used for |
| --- | --- |
| Next.js and TypeScript | The pages and the server code, in one app |
| Tailwind CSS | The styles |
| PostgreSQL with Drizzle | The data, and the search through the guides |
| Claude | Haiku 5.5 to sort tickets, Sonnet 5.6 to write answers (not switched on yet) |
| Better Auth and Resend | Signing in with an email link |
| MCP (Model Context Protocol) | The connection for other AI apps |
| Vitest and Playwright | The tests |
| Vercel and Neon | Hosting for the app and the database |

## Tests

GitHub runs all tests after every upload:

- **126 tests of the rules:** who may do what, when a fix needs approval, spending limits,
  and what happens when the AI fails.
- **About 40 browser tests**, each in Chrome, Firefox and Safari's engine. They open the
  pages at six widths from phone to large screen, in light and dark mode, and check
  accessibility.

No test calls the real Claude, so running them is free.

## Stages

| Stage | Status |
| --- | --- |
| 1. Sign-in, roles and demo | Done |
| 2. Tickets and answers from guides | Done |
| 3. Fixes and approvals | Done |
| 4. Dashboard and admin panel | Done |
| 5. Trace of every step | Done |
| 6. MCP for other AI apps | Done |
| 7. This README, with a diagram | Done |
| 8. Real AI, tested with 100 sample tickets and published results | Next |
| 9. Attack tests: messages that try to trick the agent | Planned |
| 10. Video and write-up | Planned |

## Run it on your computer

You need Node.js 22 or newer, and Docker for the database.

```bash
npm install
cp .env.example .env        # then fill in BETTER_AUTH_SECRET
docker compose up -d        # starts PostgreSQL
npm run db:migrate          # creates the tables
npm run dev                 # opens on http://localhost:3000
```

The demo buttons on the first page work right away, without a Claude key.
[Setup](docs/setup.md) explains how to sign in as yourself, run the tests and put the app online.

## Folders

```
src/
  app/          The pages. Each folder is an address, like app/sign-in
    (app)/      Pages that need a sign-in
    api/mcp/    The address that other AI apps connect to
  actions/      Functions that run on the server when a form is sent
  components/   Parts of a page
    layout/     Menus, logo, page titles
    ui/         Buttons, icons, messages
    admin/      Parts of the admin panel
    dashboard/  The chart and number boxes
    tickets/    Parts of a ticket
    guides/     The form to write a guide
    fixes/      Approve buttons, the code form, the sample phone
    connect/    The form to make an access key
  lib/          The rules of the app: roles, people, tickets, guides, email
    agent/      The AI agent, one file for each step
    fixes/      The four fixes, their safety rules and approvals
    mcp/        The tools for other AI apps
  db/           Database tables and connection
docs/           Longer explanations, and the pictures
drizzle/        SQL files that create the tables
scripts/        Commands to run by hand
tests/          Tests for the rules in src/lib
e2e/            Tests that use the app in a real browser
```

## Read more

- [How it works](docs/how-it-works.md): the parts of the app, the agent, the fixes, the limits and access
- [Use it from another AI app (MCP)](docs/mcp.md)
- [Setup](docs/setup.md): your computer, the tests and Vercel
