// Connects a real MCP client to the running app, with a key made on the page.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { expect, test } from "@playwright/test";
import { openDemo, switchPerson } from "./helpers";

test("an outside AI app asks for access, and it still waits for IT approval", async ({ page, baseURL }) => {
  await openDemo(page, "employee");
  await page.getByRole("link", { name: "AI apps" }).click();
  await expect(page.getByText("You have no keys yet.")).toBeVisible();
  await page.getByLabel("Name of the app").fill("Claude on my laptop");
  await page.getByRole("button", { name: "Create key" }).click();

  const newKey = page.getByRole("region", { name: "Your new key" });
  const key = await newKey.locator("code").first().innerText();
  expect(key).toMatch(/^helpdesk_[\w-]{43}$/);
  await expect(newKey.locator("code").nth(1)).toHaveText(
    `claude mcp add --transport http helpdesk ${baseURL}/api/mcp --header "Authorization: Bearer ${key}"`,
  );

  // The outside app
  const connect = async () => {
    const client = new Client({ name: "test-app", version: "1.0.0" });
    const headers = { Authorization: "Bearer " + key };
    await client.connect(new StreamableHTTPClientTransport(new URL(baseURL + "/api/mcp"), { requestInit: { headers } }));
    return client;
  };
  const client = await connect();
  const result = await client.callTool({
    name: "add_to_group",
    arguments: { group_name: "Finance drive", reason: "I need it for the month end" },
  });
  expect(JSON.stringify(result.content)).toContain("Status: Waiting for approval");

  // The key is shown only once.
  await page.reload();
  await expect(page.getByText(key)).toHaveCount(0);
  await expect(page.getByText(/Last used/)).toBeVisible();

  await switchPerson(page, "IT staff");
  const card = page.getByRole("article").filter({ hasText: "Add Maya Okafor to the Finance drive group" });
  await expect(card).toContainText("AI app: Claude on my laptop");
  await card.getByRole("button", { name: /^Approve/ }).click();
  await expect(page.getByText(/Approved by Sam Rivera/)).toBeVisible();

  await switchPerson(page, "Employee");
  await page.goto("/tickets/1001");
  await expect(page.getByText("Got this from an AI app")).toBeVisible();
  await expect(page.getByText("You now have access to Finance drive.")).toBeVisible();

  // After removing the key, the app is locked out.
  await page.goto("/connect");
  await page.getByRole("form", { name: "Remove the key: Claude on my laptop" }).getByRole("button").click();
  await expect(page.getByText("You have no keys yet.")).toBeVisible();
  await expect(connect()).rejects.toThrow();
});

test("the copy button copies the key", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test read the clipboard");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openDemo(page, "employee");
  await page.goto("/connect");
  await page.getByLabel("Name of the app").fill("Test");
  await page.getByRole("button", { name: "Create key" }).click();
  await page.getByRole("button", { name: "Copy: Key" }).click();
  await expect(page.getByText("Copied.")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(await page.locator("code").first().innerText());
});
