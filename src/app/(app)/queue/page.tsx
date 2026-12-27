import type { Metadata } from "next";
import { Page } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Queue" };

export default async function QueuePage() {
  await requireRole("it_staff");
  return (
    <Page title="Queue" description="Tickets that need someone from IT.">
      <EmptyState title="The queue is empty">Tickets the agent can&apos;t solve will be listed here for IT staff.</EmptyState>
    </Page>
  );
}
