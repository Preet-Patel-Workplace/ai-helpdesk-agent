import { expect, test } from "@playwright/test";
import { chooseOption, openDemo, reportProblem, switchPerson } from "./helpers";

test("an employee gets the right guide and marks the problem as solved", async ({ page }) => {
  await openDemo(page, "employee");
  await page.getByRole("button", { name: "My Outlook keeps crashing" }).click();
  await expect(page.getByLabel("Your message")).toHaveValue("My Outlook keeps crashing");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL("/tickets/1001");
  await expect(page.getByText("Sorted as an email problem")).toBeVisible();
  await expect(page.getByText("Hold Ctrl and open Outlook")).toBeVisible();

  await page.getByRole("link", { name: "Outlook closes on start" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Outlook closes on start");
  await expect(page.getByRole("link", { name: "Change this guide" })).toHaveCount(0);
  await page.goto("/guides/new");
  await expect(page).toHaveURL("/no-access");

  await page.goto("/tickets/1001");
  await page.getByRole("button", { name: "It's solved" }).click();
  await expect(page.getByText("Solved", { exact: true })).toBeVisible();
  await page.goto("/tickets");
  await expect(page.getByRole("link", { name: /My Outlook keeps crashing/ })).toBeVisible();

  // Another person's ticket stays closed, even with the right address.
  await page.goto("/tickets/1000");
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Laptop hinge is broken");
});

test("an employee asks for a person, and IT staff reply and close the ticket", async ({ page }) => {
  await openDemo(page, "employee");
  await reportProblem(page, "I am locked out of my account");
  await page.getByRole("button", { name: "Talk to a person" }).click();
  await expect(page.getByText("With IT staff")).toBeVisible();
  await expect(page.getByRole("button", { name: "Talk to a person" })).toHaveCount(0);

  const demoButtons = page.getByRole("form", { name: "Switch demo view" });
  await demoButtons.getByRole("button", { name: "IT staff" }).click();
  await expect(page).toHaveURL("/approvals");
  await page.goto("/queue");
  await page.getByRole("link", { name: /I am locked out/ }).click();
  await page.getByLabel("Reply as IT staff").fill("Your account is open again.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Sam Rivera, IT staff")).toBeVisible();
  await expect(page.getByLabel("Reply as IT staff")).toHaveValue("");
  await page.getByRole("button", { name: "Mark as solved" }).click();
  await expect(page.getByText("Solved", { exact: true })).toBeVisible();

  await demoButtons.getByRole("button", { name: "Employee" }).click();
  await expect(page).toHaveURL("/chat");
  await page.goto("/tickets/1001");
  await expect(page.getByText("Your account is open again.")).toBeVisible();
});

test("a new guide is used right away, and a retired one is not", async ({ page }) => {
  await openDemo(page, "IT staff");
  await page.goto("/guides/new");
  await page.getByLabel("Title").fill("Coffee machine blinks red");
  await page.getByLabel("When to use this guide").fill("The water tank is empty.");
  await page.getByRole("textbox", { name: "Steps" }).fill("Fill the tank.\n\nPress the button.");
  await page.getByRole("button", { name: "Save guide" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Press the button." })).toBeVisible();

  await reportProblem(page, "the coffee machine is blinking");
  await page.getByRole("link", { name: "Coffee machine blinks red" }).click();
  await page.getByRole("button", { name: "Retire" }).click();
  await expect(page.getByText("This guide is retired.")).toBeVisible();

  await reportProblem(page, "the coffee machine is blinking");
  await expect(page.getByText("With IT staff")).toBeVisible();
});

test("the queue filters work with the mouse and the keyboard", async ({ page }) => {
  await openDemo(page, "IT staff");
  await page.goto("/queue");
  const sample = page.getByRole("link", { name: /Laptop hinge is broken/ });
  await expect(sample).toBeVisible();

  await chooseOption(page, "Team", "Network");
  await expect(page).toHaveURL(/team=Network/);
  await expect(page.getByText("No ticket fits these filters.")).toBeVisible();

  // The same dropdown with only the keyboard: open, go one up, choose.
  const team = page.getByRole("combobox", { name: "Team" });
  await team.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "Network" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  // The mouse still rests on the list from before. Only the keys may move the highlight.
  await page.waitForTimeout(500);
  await expect(team).toHaveAttribute("aria-activedescendant", /-0$/);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(team).toHaveText("Desktop");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(sample).toBeVisible();

  // Escape and a press somewhere else close the list without a change.
  await team.click();
  await page.getByRole("option", { name: "Accounts" }).hover();
  await expect(team).toHaveAttribute("aria-activedescendant", /-2$/); // a moving mouse does highlight
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await team.click();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(team).toHaveText("Desktop");
});

test("the browser gets an icon for the tab and for a phone's home screen", async ({ page, request }) => {
  await page.goto("/");
  for (const rel of ["icon", "apple-touch-icon", "manifest"]) {
    const address = await page.locator(`link[rel="${rel}"]`).first().getAttribute("href");
    expect((await request.get(address!)).ok()).toBe(true);
  }
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  for (const icon of manifest.icons) {
    expect((await request.get(icon.src)).ok()).toBe(true);
  }
});

test("IT staff can read every step of the agent, and an employee can't", async ({ page }) => {
  await openDemo(page, "employee");
  await reportProblem(page, "I am locked out of my account");
  await expect(page.getByRole("link", { name: "See every step of the agent" })).toHaveCount(0);
  expect(await page.content()).not.toContain("None of the rules asks for approval");
  await page.goto("/queue/1001/trace");
  await expect(page).toHaveURL("/no-access");

  await switchPerson(page, "IT staff");
  await page.goto("/queue/1001");
  await page.getByRole("link", { name: "See every step of the agent" }).click();
  const summary = page.getByRole("region", { name: "Summary" });
  await expect(summary).toContainText("Unlocked the account");
  await expect(summary).toContainText("None of the rules asks for approval");
  const steps = page.getByRole("region", { name: "The agent replied" });
  await expect(steps).toContainText("Chose to work without AI");
  await expect(steps).toContainText("Wrong passwords: 5");
  await page.getByRole("link", { name: "Back to the ticket" }).click();
  await expect(page).toHaveURL("/queue/1001");
});
