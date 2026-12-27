// Opens every page at six screen widths, in light and dark mode. Checks that
// nothing is cut off, and that the page passes the axe accessibility rules.

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { openDemo } from "./helpers";

const WIDTHS = [360, 390, 768, 1024, 1440, 1920];
const PUBLIC_PAGES = ["/", "/sign-in", "/sign-in?problem=link", "/sign-in/confirm?token=x", "/not-a-page"];
const SIGNED_IN_PAGES = [
  "/chat",
  "/tickets",
  "/approvals",
  "/queue",
  "/dashboard",
  "/guides",
  "/admin/people",
  "/admin/rules",
  "/admin/sign-in",
  "/admin/spending",
  "/admin/log",
  "/no-access",
];

async function checkPage(page: Page, address: string, width: number) {
  await page.goto(address);
  await expect(page.locator("h1")).toBeVisible();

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
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      for (const address of PUBLIC_PAGES) {
        await checkPage(page, address, width);
      }
      await openDemo(page, "admin");
      for (const address of SIGNED_IN_PAGES) {
        await checkPage(page, address, width);
      }
      // The open "More" menu on phones
      if (width < 768) {
        await page.getByRole("button", { name: "More" }).click();
        const result = await new AxeBuilder({ page }).analyze();
        expect(result.violations).toEqual([]);
      }
    });
  }
}
