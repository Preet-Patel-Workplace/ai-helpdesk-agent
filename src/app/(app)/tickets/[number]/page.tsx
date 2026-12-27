import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TicketView } from "@/components/tickets/ticket-view";
import { requireRole } from "@/lib/current-user";
import { readTicketNumber } from "@/lib/ticket-options";
import { getTicket } from "@/lib/tickets";

export const metadata: Metadata = { title: "Ticket" };
export const maxDuration = 120; // the agent may need a while to answer a reply

export default async function MyTicketPage({ params }: { params: Promise<{ number: string }> }) {
  const user = await requireRole("employee");
  const ticket = await getTicket(user, readTicketNumber((await params).number));
  if (!ticket) {
    notFound();
  }
  return <TicketView user={user} ticket={ticket} backLink={{ href: "/tickets", text: "My tickets" }} />;
}
