import type { Metadata } from "next";
import Link from "next/link";
import { CommonIssues } from "@/components/dashboard/common-issues";
import { NumberTile } from "@/components/dashboard/number-tile";
import { WeeklyChart } from "@/components/dashboard/weekly-chart";
import { Page } from "@/components/layout/page";
import { TicketList } from "@/components/tickets/ticket-list";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";
import { getDashboard, WEEKS } from "@/lib/dashboard";
import { formatCost, formatDuration } from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireRole("it_staff");
  const numbers = await getDashboard(user.organizationId);

  if (numbers.latestTickets.length === 0) {
    return (
      <Page title="Dashboard" description="How the helpdesk is doing.">
        <EmptyState title="No numbers yet">
          Open tickets, tickets solved by the agent and common issues will show here once there are tickets to count.
        </EmptyState>
      </Page>
    );
  }

  const { byAgent, closedCount, waitingCount } = numbers;
  const percent = closedCount > 0 ? Math.round((byAgent / closedCount) * 100) : 0;
  let description = `The last ${WEEKS} weeks.`;
  if (user.isDemo) {
    description += " Most tickets here are sample data, and yours are counted too.";
  }

  return (
    <Page title="Dashboard" description={description}>
      <div className="flex flex-wrap gap-5">
        <section
          aria-label="Solved without a person"
          className="flex min-w-0 flex-[1_1_320px] flex-col justify-center gap-3.5 rounded-[24px] bg-panel p-5 text-white md:rounded-[28px] md:p-7"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-display text-[72px] leading-[0.95] font-bold tracking-[-0.04em] text-lime">
              {percent}%
            </span>
            <span className="flex-[1_1_130px] text-lg leading-snug font-medium">
              of closed tickets were solved without a person
            </span>
          </div>
          <div className="h-3.5 overflow-hidden rounded-full bg-panel-raised">
            <div className="h-full bg-lime" style={{ width: percent + "%" }} />
          </div>
          <p className="text-[15px] text-panel-muted">
            {byAgent} of {closedCount} closed tickets
          </p>
        </section>

        <section aria-label="Other numbers" className="card flex min-w-0 flex-[1.4_1_400px] items-center">
          <dl className="flex w-full flex-wrap gap-5">
            <NumberTile
              label="Open tickets"
              value={String(numbers.openCount)}
              note={waitingCount === 1 ? "1 needs approval" : `${waitingCount} need approval`}
            />
            <NumberTile
              label="Time to solve"
              value={numbers.medianMinutes === null ? "None yet" : formatDuration(numbers.medianMinutes)}
              note="Half are faster"
            />
            <NumberTile
              label="Cost per ticket"
              value={numbers.costPerTicket === null ? "None yet" : formatCost(numbers.costPerTicket)}
              note="Only the AI"
            />
          </dl>
        </section>
      </div>

      <div className="flex flex-wrap gap-5">
        <section className="card min-w-0 flex-[1.7_1_400px]">
          <h2 className="mb-2.5 text-[22px]">Tickets closed each week</h2>
          <WeeklyChart weeks={numbers.weeks} />
        </section>
        <section className="card min-w-0 flex-[1_1_280px]">
          <h2 className="mb-5 text-[22px]">Common issues, by tickets</h2>
          <CommonIssues issues={numbers.commonIssues} />
        </section>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 pt-2">
        <h2 className="text-[22px]">Latest tickets</h2>
        <Link href="/queue" className="font-medium text-link underline underline-offset-2">
          Open the queue
        </Link>
      </div>
      <TicketList tickets={numbers.latestTickets} basePath="/queue" />
    </Page>
  );
}
