import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/layout/page";
import { TicketList } from "@/components/tickets/ticket-list";
import { mainButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";
import { getMyTickets } from "@/lib/tickets";

export const metadata: Metadata = { title: "My tickets" };

export default async function TicketsPage() {
  const user = await requireRole("employee");
  const tickets = await getMyTickets(user);
  return (
    <Page title="My tickets" description="Every problem you have reported.">
      {tickets.length > 0 ? (
        <TicketList tickets={tickets} basePath="/tickets" />
      ) : (
        <EmptyState title="No tickets yet">Problems you report will be listed here with their status.</EmptyState>
      )}
      <div>
        <Link href="/chat" className={mainButton}>
          Report a problem
        </Link>
      </div>
    </Page>
  );
}
