import { readdir, readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";

type DemoRole = "employee" | "IT staff" | "admin";

const BUTTONS: Record<DemoRole, string> = {
  employee: "Try as an employee",
  "IT staff": "Try as IT staff",
  admin: "Try as admin",
};

// Each test pretends to come from its own IP address. Without this, all tests
// together would reach the limit on opening demos.
export async function setOwnIpAddress(page: Page) {
  await page.setExtraHTTPHeaders({ "x-real-ip": crypto.randomUUID() });
}

export async function openDemo(page: Page, role: DemoRole) {
  await setOwnIpAddress(page);
  await page.goto("/");
  await page.getByRole("button", { name: BUTTONS[role] }).click();
  // Wait for the last page. The app passes through /home and /admin on the way,
  // and opening another address during that time makes Safari report an error.
  await expect(page).toHaveURL(/\/(chat|approvals|admin\/people)$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/What can we fix|Approvals|Admin panel/);
}

// Waits for an email with this subject and returns the link inside it.
export async function getLinkFromEmail(to: string, subject: string): Promise<string> {
  let link = "";
  await expect(async () => {
    const files = await readdir(".outbox");
    for (const file of files.sort()) {
      const email = JSON.parse(await readFile(".outbox/" + file, "utf8"));
      if (email.to === to && email.subject.includes(subject)) {
        link = email.link;
      }
    }
    expect(link).not.toBe("");
  }).toPass({ timeout: 10000 });
  return link;
}

// Opens one of our own dropdowns and presses an option.
export async function chooseOption(page: Page, dropdownName: string, option: string) {
  await page.getByRole("combobox", { name: dropdownName, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

// Reports a problem and waits for the ticket page.
export async function reportProblem(page: Page, text: string) {
  await page.goto("/chat");
  await page.getByLabel("Your message").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/tickets\/\d+$/);
}

// Changes to another sample person of the same demo company. On a phone, the
// buttons are inside the "More" menu.
export async function switchPerson(page: Page, name: "Employee" | "IT staff" | "Admin", width = 1280) {
  if (width < 768) {
    await page.getByRole("button", { name: "More" }).click();
  }
  const demoButtons = page.getByRole("form", { name: "Switch demo view" });
  await demoButtons.getByRole("button", { name }).click();
  const firstPage = { Employee: "/chat", "IT staff": "/approvals", Admin: "/admin/people" }[name];
  await expect(page).toHaveURL(firstPage);
}
