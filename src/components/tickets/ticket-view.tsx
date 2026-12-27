// A whole ticket: the conversation, the reply box and the buttons. Employees see
// it under "My tickets" and IT staff see it under "Queue".

import Link from "next/link";
import { askForPersonAction, markSolvedAction, sendReplyAction } from "@/actions/ticket-actions";
import { CodeForm } from "@/components/fixes/code-form";
import { SamplePhone } from "@/components/fixes/sample-phone";
import { Page } from "@/components/layout/page";
import { quietButton, SubmitButton } from "@/components/ui/button";
import { BackLink } from "@/components/ui/back-link";
import type { CurrentUser } from "@/lib/current-user";
import { getAccount } from "@/lib/fixes/directory";
import { getRequestsOfTicket } from "@/lib/fixes/requests";
import { getHandover } from "@/lib/handover";
import { hasRole } from "@/lib/roles";
import { CATEGORY_LABELS, formatTicketNumber, getTeam, PRIORITY_LABELS } from "@/lib/ticket-options";
import { getConversation, type Ticket } from "@/lib/tickets";
import { AgentCard, EmployeeBubble, StaffBubble } from "./bubbles";
import { HandoverCard } from "./handover-card";
import { MessageForm } from "./message-form";
import { StatusBadge } from "./status-badge";

type TicketViewProps = {
  user: CurrentUser;
  ticket: Ticket;
  backLink: { href: string; text: string };
};

export async function TicketView({ user, ticket, backLink }: TicketViewProps) {
  const conversation = await getConversation(ticket);
  const isMine = ticket.employeeId === user.userId;
  const isWithStaff = ticket.status === "with_staff";
  const isSolved = ticket.status === "solved";
  const isWaiting = ticket.status === "waiting_approval";

  // A password reset shows the code form and the sample phone, but only to the
  // owner of the account. IT staff must never see the code.
  const requests = await getRequestsOfTicket(ticket.id);
  const lastRequest = requests[requests.length - 1];
  const isMyReset = lastRequest?.kind === "reset_password" && lastRequest.targetUserId === user.userId;
  const needsCode = isMyReset && lastRequest.status === "needs_code" && !isSolved;
  let phoneMessage = "";
  if (isMyReset && (needsCode || lastRequest.status === "done" || lastRequest.status === "approved")) {
    const account = await getAccount(user.organizationId, user.userId);
    phoneMessage = account?.phoneMessage ?? "";
  }

  const description = [
    formatTicketNumber(ticket.number),
    CATEGORY_LABELS[ticket.category],
    PRIORITY_LABELS[ticket.priority] + " priority",
    getTeam(ticket.category) + " team",
  ].join(" · ");

  let formLabel = "Your message";
  if (!isMine) {
    formLabel = "Reply as IT staff";
  } else if (isSolved) {
    formLabel = "Still not working? Write here to open the ticket again";
  }

  return (
    <Page title={ticket.title} description={description}>
      <div className="flex max-w-[780px] flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BackLink href={backLink.href}>{backLink.text}</BackLink>
          <StatusBadge status={ticket.status} />
        </div>

        {hasRole(user.role, "it_staff") && (
          <Link
            href={`/queue/${ticket.number}/trace`}
            className="self-start font-medium text-link underline underline-offset-2"
          >
            See every step of the agent, and why
          </Link>
        )}

        {!isMine && isWithStaff && <HandoverCard handover={getHandover(ticket, conversation, requests)} />}

        {conversation.map((message) => {
          if (message.author === "employee") {
            return (
              <EmployeeBubble key={message.id} text={message.text} name={isMine ? undefined : message.authorName} />
            );
          }
          if (message.author === "staff") {
            return <StaffBubble key={message.id} text={message.text} name={message.authorName} />;
          }
          return <AgentCard key={message.id} message={message} />;
        })}

        {phoneMessage && <SamplePhone message={phoneMessage} />}
        {needsCode && <CodeForm requestId={lastRequest.id} />}

        {isWaiting && !isMine && (
          <Link href="/approvals" className="font-medium text-link underline underline-offset-2">
            Decide about this request on the Approvals page
          </Link>
        )}

        {ticket.status === "checking" && (
          <p className="text-muted">
            The agent is still working on this. Refresh the page in a moment. If nothing appears after two minutes,
            send your message again or ask for a person.
          </p>
        )}

        {!isSolved && (
          <div className="flex flex-wrap gap-3">
            <form action={markSolvedAction.bind(null, ticket.number)}>
              <SubmitButton>{isMine ? "It's solved" : "Mark as solved"}</SubmitButton>
            </form>
            {isMine && !isWithStaff && (
              <form action={askForPersonAction.bind(null, ticket.number)}>
                <SubmitButton className={quietButton}>Talk to a person</SubmitButton>
              </form>
            )}
          </div>
        )}

        <MessageForm
          action={sendReplyAction.bind(null, ticket.number)}
          label={formLabel}
          placeholder={isMine ? "I tried that, but..." : "Write a reply"}
          agentAnswers={isMine && !isWithStaff && !isWaiting}
        />
      </div>
    </Page>
  );
}
