import type { Metadata } from "next";
import { Page } from "@/components/layout/page";
import { QueueFilters } from "@/components/tickets/queue-filters";
import { TicketList } from "@/components/tickets/ticket-list";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";
import { CATEGORIES, PRIORITIES, STATUSES, TEAMS } from "@/lib/ticket-options";
import { getQueue } from "@/lib/tickets";

export const metadata: Metadata = { title: "Queue" };

type QueuePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function QueuePage({ searchParams }: QueuePageProps) {
  const user = await requireRole("it_staff");
  const params = await searchParams;

  // Anyone can type anything in the address, so accept only the known choices.
  const status = (["open", "all", ...STATUSES] as const).find((choice) => choice === params.status) ?? "open";
  const team = TEAMS.find((choice) => choice === params.team);
  const priority = PRIORITIES.find((choice) => choice === params.priority);
  const category = CATEGORIES.find((choice) => choice === params.category);

  const tickets = await getQueue(user.organizationId, { status, team, priority, category });

  return (
    <Page title="Queue" description="Every ticket in the company. Urgent ones come first.">
      <QueueFilters values={{ status, team: team ?? "", priority: priority ?? "", category: category ?? "" }} />
      {tickets.length > 0 ? (
        <TicketList tickets={tickets} basePath="/queue" />
      ) : (
        <EmptyState title="No tickets here">No ticket fits these filters.</EmptyState>
      )}
    </Page>
  );
}
