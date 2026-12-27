# Setup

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
