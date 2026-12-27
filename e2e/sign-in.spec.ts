import { readdir, readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createCompany } from "@/lib/people";
import { chooseOption, getLinkFromEmail, openDemo, setOwnIpAddress } from "./helpers";

async function signInByEmail(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toContainText("a sign-in link is on its way");
  const link = await getLinkFromEmail(email, "sign-in link");
  await page.goto(link);
  await page.getByRole("button", { name: "Sign in to Helpdesk" }).click();
  return link;
}

test("an admin joins, invites a colleague, and can turn them off", async ({ page, browser }) => {
  const id = crypto.randomUUID();
  const adminEmail = `admin-${id}@test.example`;
  const staffEmail = `nina-${id}@test.example`;
  await createCompany("Test Company", adminEmail);
  await setOwnIpAddress(page);

  // The first admin signs in and types a name.
  const usedLink = await signInByEmail(page, adminEmail);
  await expect(page.getByRole("heading", { name: "Welcome to Test Company" })).toBeVisible();
  await page.getByLabel("Your full name").fill("Ada Admin");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/admin/people");

  // The admin invites Nina as IT staff.
  await page.getByLabel("Work email").fill(staffEmail);
  await chooseOption(page, "Role", "IT staff");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText(`Invite sent to ${staffEmail}.`)).toBeVisible();

  // Nina opens the invite in another browser and joins.
  const ninaContext = await browser.newContext();
  const nina = await ninaContext.newPage();
  await setOwnIpAddress(nina);
  await nina.goto(await getLinkFromEmail(staffEmail, "Join Test Company"));
  await expect(nina.getByLabel("Work email")).toHaveValue(staffEmail);
  await signInByEmail(nina, staffEmail);
  await nina.getByLabel("Your full name").fill("Nina Kaur");
  await nina.getByRole("button", { name: "Continue" }).click();
  await expect(nina).toHaveURL("/approvals");

  // A sign-in link works only once.
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await other.goto(usedLink);
  await other.getByRole("button", { name: "Sign in to Helpdesk" }).click();
  await expect(other.getByText("already been used")).toBeVisible();

  // The admin makes Nina an employee. Her next page load follows the new role.
  await page.reload();
  await chooseOption(page, "Role for Nina Kaur", "Employee");
  await expect(page.getByText("Role saved.")).toBeVisible();
  await nina.goto("/approvals");
  await expect(nina).toHaveURL("/no-access");

  // The admin turns her access off, which signs her out.
  await page.getByRole("button", { name: "Turn off: Nina Kaur" }).click();
  await expect(page.getByText("Access turned off.")).toBeVisible();
  await nina.goto("/chat");
  await expect(nina).toHaveURL("/sign-in");

  // Everything is in the activity log.
  await page.getByRole("link", { name: "Activity log" }).click();
  await expect(page.getByText(`Invited ${staffEmail} as IT staff`)).toBeVisible();
  await expect(page.getByText("Changed Nina Kaur from IT staff to Employee")).toBeVisible();
  await expect(page.getByText("Turned off access for Nina Kaur")).toBeVisible();

  // The admin signs out and can't come back without a new link.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/admin/people");
  await expect(page).toHaveURL("/sign-in");
});

test("the site owner goes from the demo to their own company", async ({ page }, testInfo) => {
  // There is only one site owner, so browsers running at the same time would
  // get in each other's way.
  test.skip(testInfo.project.name !== "chrome", "one browser is enough");
  const ownerEmail = process.env.OWNER_EMAIL!;
  await db.delete(schema.users).where(eq(schema.users.email, ownerEmail)); // from an earlier run

  // Adding your own address in the demo doesn't block it.
  await openDemo(page, "admin");
  await page.getByLabel("Work email").fill(ownerEmail);
  await page.getByRole("button", { name: "Add to demo" }).click();
  await expect(page.getByText(`${ownerEmail} was added to this demo.`)).toBeVisible();
  await page.getByRole("link", { name: "sign in to your own company" }).click();
  await expect(page).toHaveURL("/sign-in");

  await signInByEmail(page, ownerEmail);
  await expect(page.getByRole("heading", { name: "Welcome to Owner Company" })).toBeVisible();
  await page.getByLabel("Your full name").fill("Olive Owner");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/admin/people");
  await expect(page.getByRole("button", { name: "Send invite" })).toBeVisible();
  await expect(page.getByText("This is the demo")).toHaveCount(0);
});

test("a stranger sees the same message but gets no email", async ({ page }) => {
  const email = `stranger-${crypto.randomUUID()}@test.example`;
  await setOwnIpAddress(page);
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toContainText("a sign-in link is on its way");

  await page.waitForTimeout(1500); // give a wrong email time to arrive
  for (const file of await readdir(".outbox").catch(() => [])) {
    expect(await readFile(".outbox/" + file, "utf8")).not.toContain(email);
  }
});

test("asking for too many links is stopped", async ({ page }) => {
  await setOwnIpAddress(page);
  await page.goto("/sign-in");
  const email = `many-${crypto.randomUUID()}@test.example`;
  for (let i = 1; i <= 6; i++) {
    await page.getByLabel("Work email").fill(email);
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("button", { name: "Email me a sign-in link" })).toBeEnabled();
    await expect(page.getByLabel("Work email")).toHaveValue("");
  }
  await expect(page.getByRole("status")).toContainText("Too many tries");
});

test("a made-up link is refused", async ({ page }) => {
  await page.goto("/sign-in/confirm?token=made-up");
  await page.getByRole("button", { name: "Sign in to Helpdesk" }).click();
  await expect(page.getByText("already been used or has run out")).toBeVisible();
});
