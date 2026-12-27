import type { Metadata } from "next";
import { Page } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  await requireRole("it_staff");
  return (
    <Page title="Dashboard" description="How the helpdesk is doing.">
      <EmptyState title="No numbers yet">Open tickets, tickets solved by the agent and common issues will show here once there are tickets to count.</EmptyState>
    </Page>
  );
}
