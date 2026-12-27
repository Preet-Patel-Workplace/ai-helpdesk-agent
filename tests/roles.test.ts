import { expect, test } from "vitest";
import { getHomePage, getMenu, hasRole, isRole } from "@/lib/roles";

test("each role can do everything the lower roles can do", () => {
  expect(hasRole("admin", "it_staff")).toBe(true);
  expect(hasRole("it_staff", "employee")).toBe(true);
  expect(hasRole("employee", "it_staff")).toBe(false);
  expect(hasRole("it_staff", "admin")).toBe(false);
});

test("the three roles see different menus", () => {
  const employeePages = getMenu("employee").map((item) => item.href);
  const staffPages = getMenu("it_staff").map((item) => item.href);
  const adminPages = getMenu("admin").map((item) => item.href);

  expect(employeePages).toEqual(["/chat", "/tickets", "/connect"]);
  expect(staffPages).toContain("/approvals");
  expect(staffPages).not.toContain("/admin");
  expect(adminPages).toContain("/admin");
});

test("each role starts on its own first page", () => {
  expect(getHomePage("employee")).toBe("/chat");
  expect(getHomePage("it_staff")).toBe("/approvals");
  expect(getHomePage("admin")).toBe("/admin");
});

test("made-up roles are refused", () => {
  expect(isRole("admin")).toBe(true);
  expect(isRole("owner")).toBe(false);
  expect(isRole(null)).toBe(false);
});
