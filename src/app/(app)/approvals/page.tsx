import type { Metadata } from "next";
import Link from "next/link";
import { DecisionButtons } from "@/components/fixes/decision-buttons";
import { PlugPicture } from "@/components/fixes/plug-picture";
import { Page } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { requireRole } from "@/lib/current-user";
import { getRequests } from "@/lib/fixes/requests";
import { getDecisionProblem } from "@/lib/fixes/rules";
import { formatTicketNumber } from "@/lib/ticket-options";

export const metadata: Metadata = { title: "Approvals" };

const MAX_WAITING = 50;
const MAX_DECIDED = 10;

function getDescription(count: number): string {
  if (count === 0) return "Risky fixes that need a person to decide.";
  if (count === 1) return "1 request is waiting for a decision.";
  return `${count} requests are waiting for a decision.`;
}

export default async function ApprovalsPage() {
  const user = await requireRole("it_staff");
  const waiting = await getRequests(user.organizationId, ["waiting"], MAX_WAITING);
  const closed = await getRequests(user.organizationId, ["approved", "rejected", "expired"], MAX_DECIDED);

  return (
    <Page title="Approvals" description={getDescription(waiting.length)}>
      {waiting.length === 0 && (
        <EmptyState title="Nothing is waiting for you">
          When the agent wants to run a risky fix, it will ask for your approval here.
        </EmptyState>
      )}

      {waiting.map(({ request, ticketNumber, viaApp, requesterName, requesterDepartment }) => {
        const problem = getDecisionProblem(request, user.userId);
        return (
          <article key={request.id} className="card flex flex-wrap items-center gap-x-7 gap-y-5">
            <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-3.5">
              <div>
                <p className="text-sm text-muted">
                  <TicketLink number={ticketNumber} />
                  {", "}
                  <LocalTime date={request.createdAt.toISOString()} />
                </p>
                <h2 className="mt-1 text-[22px] leading-tight [overflow-wrap:anywhere]">{request.title}</h2>
              </div>
              <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[15px] [overflow-wrap:anywhere]">
                <dt className="text-muted">Asked by</dt>
                <dd>
                  {requesterName}
                  {requesterDepartment && ", " + requesterDepartment}
                </dd>
                {viaApp && (
                  <>
                    <dt className="text-muted">Sent by</dt>
                    <dd>AI app: {viaApp}</dd>
                  </>
                )}
                <dt className="text-muted">Reason</dt>
                <dd>{request.reason}</dd>
                <dt className="text-muted">Why ask</dt>
                <dd className="font-medium">{request.risk}</dd>
              </dl>
            </div>
            <div className="flex flex-[0_1_250px] flex-col items-start gap-4">
              <PlugPicture state="waiting" />
              {problem ? (
                <p className="text-[15px] font-medium">{problem}</p>
              ) : (
                <DecisionButtons requestId={request.id} title={request.title} />
              )}
            </div>
          </article>
        );
      })}

      {closed.length > 0 && (
        <section className="card">
          <h2 className="mb-3 text-[22px]">Decided before</h2>
          <ul>
            {closed.map(({ request, ticketNumber }) => (
              <li
                key={request.id}
                className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-line py-3.5"
              >
                <div className="min-w-0 flex-[1_1_280px] [overflow-wrap:anywhere]">
                  <div className="font-semibold">{request.title}</div>
                  <div className="text-[15px] text-muted">
                    <TicketLink number={ticketNumber} />
                    {" · "}
                    {request.decidedByName
                      ? `${request.status === "rejected" ? "Rejected" : "Approved"} by ${request.decidedByName}`
                      : "Nobody decided in time"}
                    {request.decidedAt && (
                      <>
                        {" · "}
                        <LocalTime date={request.decidedAt.toISOString()} />
                      </>
                    )}
                  </div>
                </div>
                <PlugPicture state={request.status === "approved" ? "joined" : "apart"} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-[15px] text-muted">
        Every decision is saved in the activity log with your name and the time. Requests run out after 24 hours.
      </p>
    </Page>
  );
}

function TicketLink({ number }: { number: number }) {
  return (
    <Link href={"/queue/" + number} className="font-mono text-link underline underline-offset-2">
      {formatTicketNumber(number)}
    </Link>
  );
}
