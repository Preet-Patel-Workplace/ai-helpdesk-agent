import type { Metadata } from "next";
import { Page } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "My tickets" };

export default async function TicketsPage() {
  await requireRole("employee");
  return (
    <Page title="My tickets" description="Every problem you have reported.">
      <EmptyState title="No tickets yet">Problems you report will be listed here with their status.</EmptyState>
    </Page>
  );
}
