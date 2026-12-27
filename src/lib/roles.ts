// The three roles in the app, and which pages each role can open.

export type Role = "employee" | "it_staff" | "admin";

// The order matters: each role can do everything the roles before it can do.
export const ROLES: Role[] = ["employee", "it_staff", "admin"];

export const ROLE_LABELS: Record<Role, string> = {
  employee: "Employee",
  it_staff: "IT staff",
  admin: "Admin",
};

// The choices inside a role dropdown.
export const ROLE_OPTIONS = ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

// Example: hasRole("admin", "it_staff") is true, because admins can do IT staff work.
export function hasRole(role: Role, neededRole: Role): boolean {
  return ROLES.indexOf(role) >= ROLES.indexOf(neededRole);
}

export function isRole(value: unknown): value is Role {
  return ROLES.includes(value as Role);
}

// ---------- Menu ----------

export type IconName = "chat" | "tickets" | "approvals" | "queue" | "dashboard" | "guides" | "admin" | "plug";

export type MenuItem = {
  href: string;
  label: string;
  shortLabel: string; // used in the phone menu, where space is small
  icon: IconName;
};

const chat: MenuItem = { href: "/chat", label: "Report a problem", shortLabel: "Report", icon: "chat" };
const tickets: MenuItem = { href: "/tickets", label: "My tickets", shortLabel: "Tickets", icon: "tickets" };
const approvals: MenuItem = { href: "/approvals", label: "Approvals", shortLabel: "Approvals", icon: "approvals" };
const queue: MenuItem = { href: "/queue", label: "Queue", shortLabel: "Queue", icon: "queue" };
const dashboard: MenuItem = { href: "/dashboard", label: "Dashboard", shortLabel: "Dashboard", icon: "dashboard" };
const guides: MenuItem = { href: "/guides", label: "Guides", shortLabel: "Guides", icon: "guides" };
const connect: MenuItem = { href: "/connect", label: "AI apps", shortLabel: "AI apps", icon: "plug" };
const admin: MenuItem = { href: "/admin", label: "Admin panel", shortLabel: "Admin", icon: "admin" };

// The menu each role sees. On a phone, the first three show and the rest are under "More".
const MENUS: Record<Role, MenuItem[]> = {
  employee: [chat, tickets, connect],
  it_staff: [approvals, queue, dashboard, guides, chat, tickets, connect],
  admin: [admin, approvals, queue, dashboard, guides, chat, tickets, connect],
};

export function getMenu(role: Role): MenuItem[] {
  return MENUS[role];
}

// The first page a person sees after signing in is the first item in their menu.
export function getHomePage(role: Role): string {
  return MENUS[role][0].href;
}
