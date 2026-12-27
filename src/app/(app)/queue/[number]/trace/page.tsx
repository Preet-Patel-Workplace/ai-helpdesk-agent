// The trace of one ticket: every step of the agent, with its reason, time and
// cost. Only for IT staff.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Page } from "@/components/layout/page";
import { TraceCard, TraceSummary } from "@/components/tickets/trace-entry";
import { BackLink } from "@/components/ui/back-link";
import { requireRole } from "@/lib/current-user";
import { formatTicketNumber, readTicketNumber } from "@/lib/ticket-options";
import { getTicket } from "@/lib/tickets";
import { getTrace } from "@/lib/trace";

export const metadata: Metadata = { title: "Trace" };

export default async function TracePage({ params }: { params: Promise<{ number: string }> }) {
  const user = await requireRole("it_staff");
  const ticket = await getTicket(user, readTicketNumber((await params).number));
  if (!ticket) {
    notFound();
  }
  const { entries, summary } = await getTrace(ticket);

  return (
    <Page title="What the agent did" description={`${formatTicketNumber(ticket.number)} · ${ticket.title}`}>
      <div className="flex max-w-[780px] flex-col gap-5">
        <BackLink href={"/queue/" + ticket.number}>Back to the ticket</BackLink>
        <TraceSummary summary={summary} />
        {entries.map((entry) => (
          <TraceCard key={entry.key} entry={entry} />
        ))}
      </div>
    </Page>
  );
}
