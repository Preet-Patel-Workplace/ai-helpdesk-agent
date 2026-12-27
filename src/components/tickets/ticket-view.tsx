// A whole ticket: the conversation, the reply box and the buttons. Employees see
// it under "My tickets" and IT staff see it under "Queue".

import { askForPersonAction, markSolvedAction, sendReplyAction } from "@/actions/ticket-actions";
import { Page } from "@/components/layout/page";
import { quietButton, SubmitButton } from "@/components/ui/button";
import { BackLink } from "@/components/ui/back-link";
import type { CurrentUser } from "@/lib/current-user";
import { CATEGORY_LABELS, formatTicketNumber, getTeam, PRIORITY_LABELS } from "@/lib/ticket-options";
import { getConversation, type Ticket } from "@/lib/tickets";
import { AgentCard, EmployeeBubble, StaffBubble } from "./bubbles";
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
          agentAnswers={isMine && !isWithStaff}
        />
      </div>
    </Page>
  );
}
