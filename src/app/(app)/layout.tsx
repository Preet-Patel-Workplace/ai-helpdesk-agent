// The frame around every signed-in page: a side menu on a computer and a
// bottom menu on a phone. The (app) folder name doesn't appear in the address.

import type { ReactNode } from "react";
import { PhoneMenu } from "@/components/layout/phone-menu";
import { SideMenu } from "@/components/layout/side-menu";
import { requireRole } from "@/lib/current-user";
import { getMenu, ROLE_LABELS } from "@/lib/roles";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireRole("employee");
  const items = getMenu(user.role);

  let roleLabel = ROLE_LABELS[user.role];
  if (user.department) {
    roleLabel = roleLabel + ", " + user.department;
  }

  return (
    <div className="md:flex">
      <SideMenu items={items} name={user.name} roleLabel={roleLabel} isDemo={user.isDemo} />
      <main className="min-w-0 flex-1 pb-28 md:px-[clamp(24px,3.5vw,48px)] md:py-9">
        <div className="mx-auto max-w-[1080px]">{children}</div>
      </main>
      {/* The key makes a fresh, closed menu when a demo visitor switches person. */}
      <PhoneMenu key={user.userId} items={items} name={user.name} roleLabel={roleLabel} isDemo={user.isDemo} />
    </div>
  );
}
