# Use it from another AI app (MCP)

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
