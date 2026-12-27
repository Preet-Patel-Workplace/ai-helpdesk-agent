import Link from "next/link";
import { LocalTime } from "@/components/ui/local-time";
import { CATEGORY_LABELS, formatTicketNumber, getTeam, PRIORITY_LABELS } from "@/lib/ticket-options";
import type { Ticket } from "@/lib/tickets";
import { StatusBadge } from "./status-badge";

type TicketListProps = {
  // employeeName is only there in the queue, where tickets come from many people.
  tickets: (Ticket & { employeeName?: string })[];
  basePath: "/tickets" | "/queue";
};

// The list on "My tickets" and "Queue". Each row opens a ticket.
export function TicketList({ tickets, basePath }: TicketListProps) {
  return (
    <ul className="card !py-2">
      {tickets.map((ticket) => (
        <li key={ticket.id} className="border-t border-line first:border-t-0">
          <Link
            href={`${basePath}/${ticket.number}`}
            className="group flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4"
          >
            <div className="min-w-0 flex-[1_1_260px]">
              <div className="font-semibold [overflow-wrap:anywhere] group-hover:underline">{ticket.title}</div>
              <div className="text-[15px] text-muted">
                <span className="font-mono text-sm">{formatTicketNumber(ticket.number)}</span>
                {ticket.employeeName && ` · ${ticket.employeeName}`}
                {` · ${CATEGORY_LABELS[ticket.category]} · ${PRIORITY_LABELS[ticket.priority]} priority`}
                {basePath === "/queue" && ` · ${getTeam(ticket.category)} team`}
                {" · "}
                <LocalTime date={ticket.createdAt.toISOString()} />
              </div>
            </div>
            <StatusBadge status={ticket.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
