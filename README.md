# AI IT helpdesk agent

**An AI automation project.** It automates the everyday work of an IT helpdesk: sorting
tickets, answering common questions, running safe fixes and handing over the rest.

A web app where employees describe an IT problem and an AI agent answers it from
the company's own guides, runs a safe fix, or hands it to a person. IT staff
approve anything risky.

**Live demo:** https://helpdesk-ai.preet-patel.dev (no account needed)

This is a personal automation project, built in stages.

| Stage | What it adds | Status |
| --- | --- | --- |
| 1. Foundation | Sign-in, three roles, demo, page layout | Done |
| 2. Tickets and answers | Chat, ticket sorting, guide search, linked sources, queue | Done |
| 3. Fixes and approvals | Four fixes, approval inbox, escalation | Done |
| 4. Dashboard and admin panel | Numbers, fix rules, spending limit | Done |
| 5. Ticket trace | Every step of the agent, with its reason, time and cost | Done |
| 6. MCP | The four fixes as tools for other AI apps | Done |
| 7. README | A diagram and a clearer explanation | Next |
| 8. Real AI test | 100 sample tickets with published results | Planned |
| 9. Attack tests | Messages that try to trick the agent | Planned |
| 10. Launch | Video and write-up | Planned |

## Technologies

- **Next.js and TypeScript** for the pages and the server code
- **Tailwind CSS** for the styles
- **PostgreSQL** for the data, with **Drizzle** to write the queries
- **Claude** (Haiku 5.5 to sort tickets, Sonnet 5.6 to write answers)
- **Better Auth** for signing in with an email link
- **MCP** (Model Context Protocol), so that other AI apps can use the helpdesk
- **Vitest** and **Playwright** for the tests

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
drizzle/        SQL files that create the tables
scripts/        Commands to run by hand
tests/          Tests for the rules in src/lib
e2e/            Tests that use the app in a real browser
```

## Run it on your computer

You need Node.js 22 or newer, and Docker for the database.

```bash
npm install
cp .env.example .env        # then fill in BETTER_AUTH_SECRET
docker compose up -d        # starts PostgreSQL
npm run db:migrate          # creates the tables
npm run dev                 # opens on http://localhost:3000
```

The demo buttons on the first page work right away. To sign in as yourself,
create a company first:

```bash
npm run create-company -- --name "My company" --admin you@example.com
```

Then go to `/sign-in` and type that email. Without a Resend key, the sign-in link
is printed in the terminal.

## How the agent answers

Each new message goes through three steps, started by `src/lib/agent/run-agent.ts`:

1. **Sort.** Claude Haiku picks a category and priority, and suggests search words.
   The team follows from the category.
2. **Search.** PostgreSQL's own text search finds up to four guides with those words.
3. **Answer.** Claude Sonnet writes a reply from those guides only, or asks for one of
   the four fixes. If it can't name the guide it used, the answer is thrown away and a
   person gets the ticket.

Every step is saved with the ticket, including the number of tokens and the cost.
When a ticket goes to IT staff, they see a handover on top: the problem, what was
already tried, and a next step.

**Basic mode:** without `ANTHROPIC_API_KEY`, or when Claude can't be reached, the app
looks for words in the message and shows the best guide as it is written. If no guide
clearly fits, the ticket goes to IT staff. The four fixes also work in basic mode, but only
for common phrases like "I am locked out".

## The trace of a ticket

IT staff can open **See every step of the agent, and why** on any ticket. The page shows
the whole history: what the agent read, what it decided, what it did, and what people did.
Each step has a short reason, the facts behind it, how long it took and what the AI cost.

- `src/lib/agent/steps.ts` and `src/lib/fixes/plan-fix.ts` describe each step.
- `src/lib/agent-message.ts` measures the time and saves the steps in the `agent_steps` table.
- `src/lib/trace.ts` puts messages and steps in one list for the page.

With AI, Claude writes the reason itself, and the page shows it as a quote. It is what the
AI says about its choice, not a proof. All other reasons come from the rules in the code.
If Claude fails halfway, the trace shows how far it came, what that cost, and that basic
mode took over. The employee sees a shorter version, and the code for a password reset is
never saved in a trace.

## Limits

**Messages:** a person can send 30 messages an hour. All demo visitors together get 50
AI replies a day, and a company gets 300. After that, basic mode takes over.

**Spending limit:** an admin sets the most that the AI may cost in a month, $5 at first
(Admin panel > Spending). `src/lib/spending.ts` adds the cost of every answer to a total
for the month, and the agent checks it before it uses AI. All demo visitors together also
share a limit of $3 a month (`DEMO_LIMIT_DOLLARS`), which a visitor can't change. An answer
that has already started is finished, so set a limit in the Claude Console as well.

## How the fixes work

Claude can only ask for a fix. Ordinary code in `src/lib/fixes` checks the rules and
decides what happens.

| Fix | What happens |
| --- | --- |
| Unlock your own account | Runs right away |
| Clear a stuck print queue in your own office | Runs right away |
| Reset your own password | Runs after you type a code from your phone |
| Add someone to a group | Waits until IT staff approve it |

An admin can change this on **Admin panel > Fix rules**: each fix runs by itself, needs
approval, or is off. Adding someone to a group can never run by itself.

These always need approval: a fix for another person (only IT staff can ask), a fix for
an admin account, and a fix for an account with unusual tries to sign in.

- Who you are comes from your sign-in, never from what you write.
- Nobody can approve their own request, or a request about their own account.
- A request runs once, and runs out after 24 hours.
- A code works once, for 10 minutes, with at most three tries.
- Every fix and decision is saved in the activity log.

**The fixes are simulated.** They change made-up accounts, groups and printers in the
demo company, never a real one. The code from the "phone" is shown on the ticket page.
A company made with `create-company` has no simulated accounts, so the agent only
answers from guides there. To connect a real system, change
`src/lib/fixes/directory.ts`.

## Use it from another AI app (MCP)

MCP is a standard way for AI apps to use tools from other programs. With it, someone can
write "unlock my account" in an app like Claude Code, and the helpdesk does it under its
own rules.

1. Open **AI apps** in the menu, type a name and create a key. This also works in the demo.
2. Run the command that the page shows, for example:

```bash
claude mcp add --transport http helpdesk https://helpdesk-ai.preet-patel.dev/api/mcp \
  --header "Authorization: Bearer helpdesk_..."
```

| Tool | What it does |
| --- | --- |
| `search_guides` | Finds how-to guides |
| `open_ticket` | Reports any problem, and the agent answers it |
| `check_ticket` | Shows the status of one of your own tickets |
| `unlock_account`, `reset_password`, `add_to_group`, `clear_print_queue` | Ask for one of the four fixes |

The code is short: `src/app/api/mcp/route.ts` checks the key, `src/lib/mcp/server.ts`
describes the tools, and `src/lib/mcp/tools.ts` does the work.

**The rules stay the same.** A key belongs to one person, and the app counts as that person.
Every fix opens a ticket and goes through the same checks as the chat (`planFix`), so a
group change still waits for IT staff.

- An app can never approve a request. There is no tool for that.
- The code for a password reset is typed on the website and never goes through the app.
- An app sees only the tickets of its own person, also when that person is IT staff.
- IT staff see on the Approvals page and in the trace which app sent a request.
- A key works for 90 days. It stops right away when it is removed or when an admin turns
  the person's access off. Only a scrambled version (a hash) is saved.
- An app shares the limit of 30 messages an hour with the website, and can send 300
  requests an hour in total.

The app has to be able to send a key in a header. Claude Code, Cursor and VS Code can.
Apps that only offer a sign-in window (OAuth), like most accounts on claude.ai, can't
connect yet.

## How the dashboard counts

`src/lib/dashboard.ts` counts the tickets of the last eight weeks. Weeks start on Monday, in UTC.

- **Solved without a person:** closed tickets that never went to IT staff and had no fix that
  a person approved or rejected. A ticket is closed when it is fixed or marked as solved.
- **Time to solve:** the median, so half of the tickets were faster.
- **Cost per ticket:** the saved AI cost divided by the number of new tickets.

A demo company starts with 64 made-up finished tickets, so there is something to see.

## Tests

The tests use their own database. Create it once:

```bash
docker compose exec db createdb -U helpdesk helpdesk_test
DATABASE_URL=postgres://helpdesk:helpdesk@localhost:5432/helpdesk_test npm run db:migrate
npx playwright install chromium
```

```bash
npm test                               # rules: roles, invites, tickets, guides, agent
npm run build && npm run test:e2e      # the app in a browser
```

The browser tests open every page at six widths from 360 to 1920 pixels, in light
and dark mode. GitHub runs all tests after every upload, also in Firefox and
Safari's engine.

No test calls the real Claude, so running them is free. The agent tests use a small
web server that pretends to be Claude.

## Put it online with Vercel

1. Import this repository in Vercel. Add one environment variable,
   `BETTER_AUTH_SECRET`, with a long random value.
2. The first deployment fails, because there is no database yet. That is expected.
3. In the project's **Storage** tab, create a Neon database and connect it to the
   project. Turn on a database branch for **Preview**, so test versions of the site
   never touch the live data.
4. Redeploy. `vercel.json` creates the tables before every build.

5. To turn on the AI, create a key in the Claude Console and add it as
   `ANTHROPIC_API_KEY` under **Settings > Environment Variables**. Then redeploy.

The demo works after step 4, in basic mode. Signing in by email also needs `RESEND_API_KEY`
and `EMAIL_FROM`.

## How access works

- There are no passwords. A person gets a sign-in link by email. It works once,
  for 15 minutes.
- Only invited people can sign in. An invite lasts 7 days.
- Every page and every action checks the role on the server, so typing an address
  doesn't open a hidden page.
- Turning someone's access off signs them out everywhere.
- Changes to people are saved in an activity log. The database refuses to edit or
  delete its entries.
- Each demo visitor gets their own sample company, which is deleted after a day.
