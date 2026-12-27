// Creates a company and invites its first admin.
// Usage: npm run create-company -- --name "My company" --admin you@example.com

import { parseArgs } from "node:util";
import * as z from "zod";
import { sendInviteEmail } from "@/lib/email";
import { createCompany, PeopleError } from "@/lib/people";
import { getSiteUrl } from "@/lib/site-url";

async function main() {
  const { values } = parseArgs({
    options: { name: { type: "string" }, admin: { type: "string" } },
  });
  const name = z.string().trim().min(1).max(80).safeParse(values.name);
  const email = z.email().toLowerCase().safeParse(values.admin);
  if (!name.success || !email.success) {
    console.error('Usage: npm run create-company -- --name "My company" --admin you@example.com');
    process.exit(1);
  }

  await createCompany(name.data, email.data);
  const link = `${getSiteUrl()}/sign-in?email=${encodeURIComponent(email.data)}`;
  await sendInviteEmail(email.data, name.data, link);
  console.log(`Created ${name.data}. ${email.data} can now sign in at ${getSiteUrl()}/sign-in`);
  process.exit(0);
}

main().catch((error) => {
  // Show a short message for a known mistake, and the full error for a bug.
  console.error(error instanceof PeopleError ? error.message : error);
  process.exit(1);
});
