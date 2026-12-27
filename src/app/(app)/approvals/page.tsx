import type { Metadata } from "next";
import { Page } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  await requireRole("it_staff");
  return (
    <Page title="Approvals" description="Risky fixes that need a person to decide.">
      <EmptyState title="Nothing is waiting for you">When the agent wants to run a risky fix, it will ask for your approval here.</EmptyState>
    </Page>
  );
}
