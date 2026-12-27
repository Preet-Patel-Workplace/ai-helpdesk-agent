# AI IT helpdesk agent

A web app where employees describe an IT problem and an AI agent answers it from
the company's own guides, runs a safe fix, or hands it to a person. IT staff
approve anything risky.

**Live demo:** https://ai-helpdesk-agent-pi.vercel.app (no account needed)

This is a personal project, built in stages.

| Stage | What it adds | Status |
| --- | --- | --- |
| 1. Foundation | Sign-in, three roles, demo, page layout | Done |
| 2. Tickets and answers | Chat, ticket sorting, article search | Next |
| 3. Fixes and approvals | Four fixes, approval inbox, escalation | Planned |
| 4. Dashboard and admin panel | Numbers, fix rules, spending limit | Planned |
| 5. Testing | 100 sample tickets, attack tests | Planned |
| 6. Launch | Own domain, video | Planned |

Pages that belong to a later stage are empty for now.

## Technologies

- **Next.js and TypeScript** for the pages and the server code
- **Tailwind CSS** for the styles
- **PostgreSQL** for the data, with **Drizzle** to write the queries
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
  lib/          The rules of the app: roles, people, demo, email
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

## Tests

The tests use their own database. Create it once:

```bash
docker compose exec db createdb -U helpdesk helpdesk_test
DATABASE_URL=postgres://helpdesk:helpdesk@localhost:5432/helpdesk_test npm run db:migrate
npx playwright install chromium
```

```bash
npm test                               # rules: roles, invites, demo, limits
npm run build && npm run test:e2e      # the app in a browser
```

The browser tests open every page at six widths from 360 to 1920 pixels, in light
and dark mode. GitHub runs all tests after every upload, also in Firefox and
Safari's engine.

## Put it online with Vercel

1. Import this repository in Vercel. Add one environment variable,
   `BETTER_AUTH_SECRET`, with a long random value.
2. The first deployment fails, because there is no database yet. That is expected.
3. In the project's **Storage** tab, create a Neon database and connect it to the
   project. Turn on a database branch for **Preview**, so test versions of the site
   never touch the live data.
4. Redeploy. `vercel.json` creates the tables before every build.

The demo works after these steps. Signing in by email also needs `RESEND_API_KEY`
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
