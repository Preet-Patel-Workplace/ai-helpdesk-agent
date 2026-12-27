import { expect, test } from "@playwright/test";
import { openDemo } from "./helpers";

const STAFF_PAGES = ["/approvals", "/queue", "/dashboard", "/guides"];
const ADMIN_PAGES = ["/admin", "/admin/people", "/admin/rules", "/admin/sign-in", "/admin/spending", "/admin/log"];

test("an employee sees only employee pages, even by typing the address", async ({ page }) => {
  await openDemo(page, "employee");
  await expect(page).toHaveURL("/chat");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveText([
    "Report a problem",
    "My tickets",
    "AI apps",
  ]);
  for (const address of [...STAFF_PAGES, ...ADMIN_PAGES]) {
    await page.goto(address);
    await expect(page).toHaveURL("/no-access");
  }
});

test("IT staff see the IT pages but not the admin panel", async ({ page }) => {
  await openDemo(page, "IT staff");
  await expect(page).toHaveURL("/approvals");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveText([
    "Approvals",
    "Queue",
    "Dashboard",
    "Guides",
    "Report a problem",
    "My tickets",
    "AI apps",
  ]);
  for (const address of STAFF_PAGES) {
    await page.goto(address);
    await expect(page).toHaveURL(address);
  }
  for (const address of ADMIN_PAGES) {
    await page.goto(address);
    await expect(page).toHaveURL("/no-access");
  }
});

test("every link in the admin's menu and tabs opens its page", async ({ page }) => {
  await openDemo(page, "admin");
  await expect(page).toHaveURL("/admin/people");
  for (const name of ["Fix rules", "Sign-in", "Spending", "Activity log", "People"]) {
    const tab = page.getByRole("navigation", { name: "Admin panel" }).getByRole("link", { name });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-current", "page");
  }
  const menu = page.getByRole("navigation", { name: "Main" });
  for (const [name, address] of [
    ["Approvals", "/approvals"],
    ["Queue", "/queue"],
    ["Dashboard", "/dashboard"],
    ["Guides", "/guides"],
    ["Report a problem", "/chat"],
    ["My tickets", "/tickets"],
    ["AI apps", "/connect"],
    ["Admin panel", "/admin/people"],
  ]) {
    await menu.getByRole("link", { name }).click();
    await expect(page).toHaveURL(address);
  }
});

test("switching people stays in the same sample company", async ({ page }) => {
  await openDemo(page, "admin");
  await page.getByLabel("Work email").fill("new.person@test.example");
  await page.getByRole("button", { name: "Add to demo" }).click();
  await expect(page.getByText("was added to this demo. No email was sent.")).toBeVisible();

  const demoButtons = page.getByRole("form", { name: "Switch demo view" });
  await demoButtons.getByRole("button", { name: "Employee" }).click();
  await expect(page).toHaveURL("/chat");
  await demoButtons.getByRole("button", { name: "Admin" }).click();
  await expect(page).toHaveURL("/admin/people");

  // The invite from before is still there, and can be cancelled.
  await page.getByRole("button", { name: "Cancel invite: new.person@test.example" }).click();
  await expect(page.getByText("Invite cancelled.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel invite: new.person@test.example" })).toHaveCount(0);
});

test("a sample person who is turned off can't be opened until turned on", async ({ page }) => {
  await openDemo(page, "admin");
  const demoButtons = page.getByRole("form", { name: "Switch demo view" });
  await page.getByRole("button", { name: "Turn off: Maya Okafor" }).click();
  await expect(page.getByText("Access turned off.")).toBeVisible();
  await demoButtons.getByRole("button", { name: "Employee" }).click();
  await expect(page.getByText("access is turned off")).toBeVisible();

  await page.goto("/admin/people");
  await page.getByRole("button", { name: "Turn on: Maya Okafor" }).click();
  await expect(page.getByText("Access turned on.")).toBeVisible();
  await demoButtons.getByRole("button", { name: "Employee" }).click();
  await expect(page).toHaveURL("/chat");
});

test("leaving the demo signs the visitor out", async ({ page }) => {
  await openDemo(page, "employee");
  await page.getByRole("button", { name: "Leave demo" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/chat");
  await expect(page).toHaveURL("/sign-in");
});

test("on a phone, the More button holds the other pages", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page, "admin");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("link", { name: "Guides" }).click();
  await expect(page).toHaveURL("/guides");
  await expect(page.locator("#more-menu")).toHaveCount(0);

  await page.getByRole("button", { name: "More" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#more-menu")).toHaveCount(0);

  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Leave demo" }).click();
  await expect(page).toHaveURL("/");
});

test("the side menu fits on a small laptop without its own scroll bar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await openDemo(page, "admin"); // the admin has the longest menu
  const hiddenPixels = await page.locator("aside").evaluate((menu) => menu.scrollHeight - menu.clientHeight);
  expect(hiddenPixels).toBe(0);
});

test("Chrome shows our own slim scroll bar", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Safari and Firefox use their own scroll bars");
  await page.goto("/");
  const width = await page.evaluate(() => getComputedStyle(document.documentElement, "::-webkit-scrollbar").width);
  expect(width).toBe("12px");
});
