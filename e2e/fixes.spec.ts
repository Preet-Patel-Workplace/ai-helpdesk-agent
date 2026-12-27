import { expect, test } from "@playwright/test";
import { openDemo, reportProblem, switchPerson } from "./helpers";

test("a locked account is unlocked in the chat", async ({ page }) => {
  await openDemo(page, "employee");
  await page.getByRole("button", { name: "I am locked out of my account" }).click();
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL("/tickets/1001");
  await expect(page.getByText("Fixed", { exact: true })).toBeVisible();
  await expect(page.getByText("5 wrong passwords, no other warning signs")).toBeVisible();
  await expect(page.getByText("Your account is unlocked.")).toBeVisible();
});

test("asking for access: it waits, IT staff approve it, and the employee sees it", async ({ page }) => {
  await openDemo(page, "employee");
  await reportProblem(page, "I need access to the Finance drive");
  await expect(page.getByText("Waiting for approval")).toBeVisible();
  await expect(page.getByText("Nothing changes until someone approves")).toBeVisible();

  await switchPerson(page, "IT staff");
  await expect(page.getByText("2 requests are waiting for a decision.")).toBeVisible();
  await expect(page.getByText("Opens 1,280 shared files to read and edit")).toBeVisible();
  await page.getByRole("button", { name: "Approve: Add Maya Okafor to the Finance drive group" }).click();
  await expect(page.getByText(/Approved by Sam Rivera/)).toBeVisible();
  await expect(page.getByText("1 request is waiting for a decision.")).toBeVisible();

  await switchPerson(page, "Employee");
  await page.goto("/tickets/1001");
  await expect(page.getByText("Fixed", { exact: true })).toBeVisible();
  await expect(page.getByText("You now have access to Finance drive.")).toBeVisible();

  await switchPerson(page, "Admin");
  await page.goto("/admin/log");
  await expect(page.getByText("Approved: Add Maya Okafor to the Finance drive group (HD-1001)")).toBeVisible();
});

test("a rejected request goes to IT staff with a handover", async ({ page }) => {
  await openDemo(page, "IT staff");
  await page.getByRole("button", { name: "Reject: Add Tomas Ruiz to the VPN group" }).click();
  await expect(page.getByText("Nothing is waiting for you")).toBeVisible();
  await page.getByRole("link", { name: "HD-999" }).click();
  const handover = page.getByRole("region", { name: "Handover" });
  await expect(handover).toContainText("Add Tomas Ruiz to the VPN group: rejected");
  await expect(handover).toContainText("Explain why the request was rejected");
});

test("a password reset needs the code from the sample phone", async ({ page }) => {
  await openDemo(page, "employee");
  await reportProblem(page, "I forgot my password");
  const phone = page.getByRole("region", { name: "Your sample phone" });
  const code = /\d{6}/.exec(await phone.innerText())![0];

  await page.getByLabel("Six-digit code").fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByText("You have 2 tries left.")).toBeVisible();

  // IT staff can open the ticket, but they don't see the code.
  const address = page.url();
  await switchPerson(page, "IT staff");
  await page.goto(address.replace("/tickets/", "/queue/"));
  await expect(page.getByText("Sent a code to your phone")).toBeVisible();
  expect(await page.content()).not.toContain(code);

  await switchPerson(page, "Employee");
  await page.goto(address);
  await page.getByLabel("Six-digit code").fill(code);
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByText("Fixed", { exact: true })).toBeVisible();
  await expect(phone).toContainText("Choose a new password");
});

test("IT staff can't approve their own request", async ({ page }) => {
  await openDemo(page, "IT staff");
  await reportProblem(page, "I need access to the HR drive");
  await page.goto("/approvals");
  await expect(page.getByText("You asked for this, so someone else has to decide.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Approve: Add Sam/ })).toHaveCount(0);
});
