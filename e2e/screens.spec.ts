// Opens every page at six screen widths, in light and dark mode. Checks that
// nothing is cut off, and that the page passes the axe accessibility rules.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { openDemo, reportProblem, switchPerson } from "./helpers";

const WIDTHS = [360, 390, 768, 1024, 1440, 1920];
const PUBLIC_PAGES = ["/", "/sign-in", "/sign-in?problem=link", "/sign-in/confirm?token=x", "/not-a-page"];
const SIGNED_IN_PAGES = [
  "/chat",
  "/tickets",
  "/approvals",
  "/queue",
  "/queue?status=needs_reply", // empty list
  "/queue/1000", // the sample ticket, with a handover
  "/queue/999", // the sample request that waits for approval
  "/queue/1000/trace",
  "/queue/998/trace", // a finished sample ticket, with AI costs
  "/dashboard",
  "/guides",
  "/guides/new",
  "/connect",
  "/admin/people",
  "/admin/rules",
  "/admin/sign-in",
  "/admin/spending",
  "/admin/log",
  "/no-access",
];

async function checkPage(page: Page, address: string, width: number) {
  await page.goto(address);
  await checkScreen(page, address, width);
}

async function checkScreen(page: Page, address: string, width: number) {
  await expect(page.locator("h1")).toBeVisible();
  await expect(page).toHaveTitle(/Helpdesk/); // after a link, the title arrives a moment later

  // Every element has to fit inside the screen. Drawings are allowed to be cut.
  const cutOff = await page.evaluate(() => {
    const names: string[] = [];
    for (const element of document.querySelectorAll("body *:not(svg):not(svg *)")) {
      const box = element.getBoundingClientRect();
      if (box.width > 0 && (box.right > window.innerWidth + 1 || box.left < -1)) {
        names.push(element.tagName + " " + element.textContent?.slice(0, 40));
      }
    }
    return names;
  });
  expect(cutOff, `${address} at ${width}`).toEqual([]);

  const result = await new AxeBuilder({ page }).analyze();
  const problems = result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`);
  expect(problems, `${address} at ${width}`).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of WIDTHS) {
    test(`all pages fit at ${width} pixels in ${colorScheme} mode`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      for (const address of PUBLIC_PAGES) {
        await checkPage(page, address, width);
      }
      await openDemo(page, "admin");
      for (const address of SIGNED_IN_PAGES) {
        await checkPage(page, address, width);
      }

      // A ticket with an answer, the guide behind it, and the form to change it
      await reportProblem(page, "My Outlook keeps crashing");
      await checkScreen(page, "ticket", width);
      await page.getByRole("link", { name: "See every step of the agent" }).click();
      await expect(page.getByRole("region", { name: "Summary" })).toBeVisible();
      await checkScreen(page, "trace", width);
      await page.getByRole("link", { name: "Back to the ticket" }).click();
      await page.getByRole("link", { name: "Outlook closes on start" }).click();
      await expect(page.getByRole("link", { name: "Change this guide" })).toBeVisible();
      await checkScreen(page, "guide", width);
      await page.getByRole("link", { name: "Change this guide" }).click();
      await expect(page.getByRole("button", { name: "Save guide" })).toBeVisible();
      await checkScreen(page, "change guide", width);

      // The code form and the sample phone. Alex is an admin, so a reset for Alex needs
      // approval. That is why this part uses the employee.
      await switchPerson(page, "Employee", width);
      await reportProblem(page, "I forgot my password");
      await expect(page.getByLabel("Six-digit code")).toBeVisible();
      await checkScreen(page, "code form", width);
      await reportProblem(page, "I need access to the Finance drive");
      await checkScreen(page, "waiting ticket", width);

      // Approvals with two waiting requests, then with decided ones
      await switchPerson(page, "Admin", width);
      await checkPage(page, "/approvals", width);
      await page.getByRole("button", { name: /^Approve: Add Maya/ }).click();
      await page.getByRole("button", { name: /^Reject: Add Tomas/ }).click();
      await expect(page.getByText("Nothing is waiting for you")).toBeVisible();
      await expect(page.getByText(/Rejected by Alex/)).toBeVisible();
      await checkScreen(page, "decided requests", width);

      // A new access key, with the long command to copy
      await page.goto("/connect");
      await page.getByLabel("Name of the app").fill("Claude on my laptop");
      await page.getByRole("button", { name: "Create key" }).click();
      await expect(page.getByRole("region", { name: "Your new key" })).toBeVisible();
      await expect(page.getByText("Not used yet")).toBeVisible();
      await checkScreen(page, "new key", width);

      // The spending page at its limit
      await page.goto("/admin/spending");
      await page.getByLabel("Limit in US dollars").fill("0");
      await page.getByRole("button", { name: "Save limit" }).click();
      await expect(page.getByText("The limit is reached")).toBeVisible();
      await checkScreen(page, "limit reached", width);

      // An open dropdown
      await page.goto("/queue");
      await page.getByRole("combobox", { name: "Category" }).click();
      await expect(page.getByRole("listbox")).toBeVisible();
      await checkScreen(page, "open dropdown", width);
      await page.keyboard.press("Escape");

      // The open "More" menu on phones
      if (width < 768) {
        await page.getByRole("button", { name: "More" }).click();
        const result = await new AxeBuilder({ page }).analyze();
        expect(result.violations).toEqual([]);
      }
    });
  }
}
