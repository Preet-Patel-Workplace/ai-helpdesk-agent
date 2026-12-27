# AI IT helpdesk agent

A web app where employees describe an IT problem and an AI agent answers it from
the company's own guides, runs a safe fix, or hands it to a person. IT staff
approve anything risky.

**Live demo:** https://helpdesk-ai.preet-patel.dev (no account needed)

This is a personal project, built in stages.

| Stage | What it adds | Status |
| --- | --- | --- |
| 1. Foundation | Sign-in, three roles, demo, page layout | Done |
| 2. Tickets and answers | Chat, ticket sorting, guide search, linked sources, queue | Done |
| 3. Fixes and approvals | Four fixes, approval inbox, escalation | Done |
| 4. Dashboard and admin panel | Numbers, fix rules, spending limit | Next |
| 5. Testing | 100 sample tickets, attack tests | Planned |
| 6. Launch | Own domain, video | Planned |

Pages that belong to a later stage are empty for now.

## Technologies

- **Next.js and TypeScript** for the pages and the server code
- **Tailwind CSS** for the styles
- **PostgreSQL** for the data, with **Drizzle** to write the queries
- **Claude** (Haiku 5.5 to sort tickets, Sonnet 5.6 to write answers)
- **Better Auth** for signing in with an email link
- **Vitest** and **Playwright** for the tests

## Folders

```
src/
  app/          The pages. Each folder is an address, like app/sign-in
    (app)/      Pages that need a sign-in
  actions/      Functions that run on the server when a form is sent
  components/   Parts of a page
    layout/     Menus, logo, page titles
    ui/         Buttons, icons, messages
    admin/      Parts of the admin panel
    tickets/    Parts of a ticket
    guides/     The form to write a guide
    fixes/      Approve buttons, the code form, the sample phone
  lib/          The rules of the app: roles, people, tickets, guides, email
    agent/      The AI agent, one file for each step
    fixes/      The four fixes, their safety rules and approvals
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

**Limits:** a person can send 30 messages an hour. All demo visitors together get 50
AI replies a day, and a company gets 300. After that, basic mode takes over.

## How the fixes work

Claude can only ask for a fix. Ordinary code in `src/lib/fixes` checks the rules and
decides what happens.

| Fix | What happens |
| --- | --- |
| Unlock your own account | Runs right away |
| Clear a stuck print queue in your own office | Runs right away |
| Reset your own password | Runs after you type a code from your phone |
| Add someone to a group | Waits until IT staff approve it |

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
