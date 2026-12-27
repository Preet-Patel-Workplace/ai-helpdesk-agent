import { expect, test } from "@playwright/test";
import { chooseOption, openDemo, reportProblem, switchPerson } from "./helpers";

test("the dashboard shows numbers, and a new ticket changes them", async ({ page }) => {
  await openDemo(page, "IT staff");
  await page.goto("/dashboard");
  const others = page.getByRole("region", { name: "Other numbers" });
  await expect(others).toContainText("Open tickets2");
  await expect(others).toContainText("1 needs approval");
  const solved = page.getByRole("region", { name: "Solved without a person" });
  const before = /(\d+) of (\d+) closed tickets/.exec(await solved.innerText())!;

  // Pointing at a week shows its numbers.
  const firstWeek = page.getByRole("button", { name: /^Week of/ }).first();
  await firstWeek.hover();
  await expect(page.getByRole("status")).toHaveText((await firstWeek.getAttribute("aria-label"))!);

  // One ticket that the agent fixes alone, and one that waits for approval
  await switchPerson(page, "Employee");
  await reportProblem(page, "I am locked out of my account");
  await expect(page.getByText("Fixed", { exact: true })).toBeVisible();
  await reportProblem(page, "I need access to the Finance drive");
  await expect(page.getByText("Waiting for approval")).toBeVisible();

  await switchPerson(page, "IT staff");
  await page.goto("/dashboard");
  await expect(others).toContainText("Open tickets3");
  await expect(others).toContainText("2 need approval");
  await expect(solved).toContainText(`${Number(before[1]) + 1} of ${Number(before[2]) + 1} closed tickets`);
  await expect(page.getByRole("link", { name: /I need access to the Finance drive/ })).toBeVisible();
});

test("an admin changes a fix rule, and the agent follows it", async ({ page }) => {
  await openDemo(page, "admin");
  await page.goto("/admin/rules");
  await chooseOption(page, "Rule for: Unlock an account", "Needs approval");
  await expect(page.getByText("Saved. Unlock an account: needs approval.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Rule for: Unlock an account" })).toHaveText("Needs approval");

  // Group changes can't be set to run by themselves.
  await page.getByRole("combobox", { name: "Rule for: Add someone to a group" }).click();
  await expect(page.getByRole("option")).toHaveText(["Needs approval", "Off"]);
  await page.keyboard.press("Escape");

  await switchPerson(page, "Employee");
  await reportProblem(page, "I am locked out of my account");
  await expect(page.getByText("Waiting for approval")).toBeVisible();

  await switchPerson(page, "Admin");
  await page.goto("/admin/log");
  await expect(page.getByText('Changed the rule "Unlock an account" to "Needs approval"')).toBeVisible();
});

test("an admin changes the spending limit", async ({ page }) => {
  await openDemo(page, "admin");
  await page.goto("/admin/spending");
  await expect(page.getByText("used of $5 this month")).toBeVisible();
  const field = page.getByLabel("Limit in US dollars");
  const button = page.getByRole("button", { name: "Save limit" });

  for (const wrong of ["-5", "2.5", "abc", "1001"]) {
    await field.fill(wrong);
    await button.click();
    await expect(page.getByText("Type a whole number from 0 to 1000.")).toBeVisible();
    await page.reload();
  }
  await field.fill("20");
  await button.click();
  await expect(page.getByText("Saved. The limit is $20 a month.")).toBeVisible();
  await expect(page.getByText("used of $20 this month")).toBeVisible();

  await page.goto("/admin/log");
  await expect(page.getByText("Changed the monthly AI limit to $20")).toBeVisible();
});
