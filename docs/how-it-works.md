# How it works

This page explains the parts of the helpdesk in more detail. The [README](../README.md)
has the short version, with a diagram of one ticket.

## The parts

```mermaid
flowchart TD
    browser["Web browser"]
    app["Another AI app"]

    subgraph site["The Next.js app, on Vercel"]
        pages["Pages and forms<br/>src/app"]
        mcp["MCP address<br/>src/app/api/mcp"]
        agent["Agent<br/>src/lib/agent"]
        rules["Fixes and safety rules<br/>src/lib/fixes"]
    end

    db[("PostgreSQL<br/>tickets, guides, steps, log")]
    claude["Claude API<br/>optional"]
    email["Resend<br/>sign-in emails"]

    browser --> pages
    app -- "personal key" --> mcp
    pages --> agent
    pages -- "approve, type a code" --> rules
    mcp --> agent
    agent --> rules
    agent -. "sort and answer" .-> claude
    agent --> db
    rules --> db
    pages --> email
```

Everything runs in one Next.js app. The agent asks Claude questions, but Claude can't reach
the database or run a fix. Without a Claude key, the dotted line is not used and the app
works in basic mode.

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

## Message and spending limits

**Messages:** a person can send 30 messages an hour. All demo visitors together get 50
AI replies a day, and a company gets 300. After that, basic mode takes over.

**Spending limit:** an admin sets the most that the AI may cost in a month, $5 at first
(Admin panel > Spending). `src/lib/spending.ts` adds the cost of every answer to a total
for the month, and the agent checks it before it uses AI. All demo visitors together also
share a limit of $3 a month (`DEMO_LIMIT_DOLLARS`), which a visitor can't change. An answer
that has already started is finished, so set a limit in the Claude Console as well.

## How the dashboard counts

`src/lib/dashboard.ts` counts the tickets of the last eight weeks. Weeks start on Monday, in UTC.

- **Solved without a person:** closed tickets that never went to IT staff and had no fix that
  a person approved or rejected. A ticket is closed when it is fixed or marked as solved.
- **Time to solve:** the median, so half of the tickets were faster.
- **Cost per ticket:** the saved AI cost divided by the number of new tickets.

A demo company starts with 64 made-up finished tickets, so there is something to see.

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
- People added in a demo get no email and can't sign in. Their address is saved with
  the id of the demo company in it, so it stays free for real companies.
- Visitors can't create a real company. The site owner's company is created when the
  address in the `OWNER_EMAIL` setting asks for its first sign-in link.
