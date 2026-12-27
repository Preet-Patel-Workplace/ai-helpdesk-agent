import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { db, schema } from "@/db";
import { addGuide, changeGuide, getGuide, searchGuides, setGuideRetired } from "@/lib/guides";
import { addSampleGuides } from "@/lib/sample-data";
import { makeCompany } from "./helpers";

async function makeCompanyWithGuides() {
  const admin = await makeCompany();
  await addSampleGuides(db, admin.organizationId);
  return admin;
}

test.each([
  ["My Outlook keeps crashing", "Outlook closes on start"],
  ["I am locked out of my account", "Locked out of your account"],
  ["I need access to the Finance shared drive", "Ask for access to a shared drive or group"],
  ["the printer won't print, jobs are stuck", "Printer does not print"],
  ["I forgot my password", "Forgot or change your password"],
  ["wifi keeps disconnecting", "Wi-Fi is slow or does not connect"],
  ["My second monitor has no signal", "External screen is not detected"],
  ["got a strange phishing email with a link", "Report a suspicious email"],
])("%s finds the right guide", async (problem, title) => {
  const admin = await makeCompanyWithGuides();
  const found = await searchGuides(admin.organizationId, problem);
  expect(found[0].title).toBe(title);
  expect(found[0].titleMatches).toBeGreaterThanOrEqual(2);
});

test("strange text doesn't break the search", async () => {
  const admin = await makeCompanyWithGuides();
  for (const text of ["", "???", "the a of", "' | & ! <-> :* \\ (", "a&b it's \\' http://x.com/?a=1&b='2'"]) {
    await expect(searchGuides(admin.organizationId, text)).resolves.toBeInstanceOf(Array);
  }
});

test("the search leaves out retired guides and other companies", async () => {
  const admin = await makeCompanyWithGuides();
  const otherAdmin = await makeCompany();
  expect(await searchGuides(otherAdmin.organizationId, "outlook crash")).toEqual([]);

  const guide = (await searchGuides(admin.organizationId, "outlook crash"))[0];
  await setGuideRetired(admin, guide.id, true);
  const found = await searchGuides(admin.organizationId, "outlook crash");
  expect(found.map((item) => item.id)).not.toContain(guide.id);
});

test("guides can't be read or changed from another company", async () => {
  const admin = await makeCompany();
  const otherAdmin = await makeCompany();
  const text = { title: "Coffee machine", description: "It blinks.", steps: ["Add water."], keywords: "" };
  const id = await addGuide(admin, text);

  expect(await getGuide(otherAdmin.organizationId, id)).toBeNull();
  expect(await changeGuide(otherAdmin, id, { ...text, title: "Hacked" })).toBe(false);
  expect(await setGuideRetired(otherAdmin, id, true)).toBe(false);
  expect((await getGuide(admin.organizationId, id))?.title).toBe("Coffee machine");

  const log = await db
    .select()
    .from(schema.auditEvents)
    .where(eq(schema.auditEvents.organizationId, admin.organizationId));
  expect(log.map((event) => event.summary)).toEqual(['Added the guide "Coffee machine"']);
});
