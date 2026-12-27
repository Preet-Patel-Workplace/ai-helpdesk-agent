// The title and tabs on top of every admin page.

import type { ReactNode } from "react";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { Page } from "@/components/layout/page";
import { requireRole } from "@/lib/current-user";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireRole("admin");
  return (
    <Page title="Admin panel" description="People, rules, sign-in and spending for the whole company.">
      <AdminTabs />
      {children}
    </Page>
  );
}
