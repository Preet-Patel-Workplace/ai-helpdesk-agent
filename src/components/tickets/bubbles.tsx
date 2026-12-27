import Link from "next/link";
import type { ReactNode } from "react";
import type { getConversation } from "@/lib/tickets";
import { StepTrail } from "./step-trail";

type Message = Awaited<ReturnType<typeof getConversation>>[number];

// A message from the employee, on the right. IT staff also see who wrote it.
export function EmployeeBubble({ text, name }: { text: string; name?: string }) {
  return (
    <div className="flex max-w-[85%] flex-col items-end gap-1 self-end md:max-w-[80%]">
      {name && <span className="px-2 text-sm text-muted">{name}</span>}
      <p className="rounded-[24px_24px_6px_24px] bg-panel px-5 py-3.5 whitespace-pre-wrap text-white [overflow-wrap:anywhere] md:text-[17px]">
        {text}
      </p>
    </div>
  );
}

// A message from IT staff, on the left.
export function StaffBubble({ text, name }: { text: string; name: string }) {
  return (
    <div className="flex max-w-[85%] flex-col items-start gap-1 self-start md:max-w-[80%]">
      <span className="px-2 text-sm text-muted">{name}, IT staff</span>
      <p className="rounded-[24px_24px_24px_6px] bg-surface px-5 py-3.5 whitespace-pre-wrap [overflow-wrap:anywhere] md:text-[17px]">
        {text}
      </p>
    </div>
  );
}

// A reply from the agent: the steps it took, then the answer and its sources.
export function AgentCard({ message }: { message: Message }) {
  return (
    <section aria-label="Reply from the helpdesk agent" className="card flex flex-col gap-5">
      {message.trail.length > 0 && <StepTrail steps={message.trail} />}
      <div className="flex flex-col gap-2.5 rounded-[18px] bg-page px-5 py-4 [overflow-wrap:anywhere]">
        <p className="whitespace-pre-wrap">{message.text}</p>
        {message.steps.length > 0 && <NumberedSteps steps={message.steps} />}
        {message.sources.length > 0 && (
          <p className="text-[15px]">
            {message.sources.length === 1 ? "Source: " : "Sources: "}
            {message.sources.map((source, i) => (
              <span key={source.id}>
                {i > 0 && ", "}
                <SourceLink href={"/guides/" + source.id}>{source.title}</SourceLink>
              </span>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-medium text-link underline underline-offset-2">
      {children}
    </Link>
  );
}

export function NumberedSteps({ steps }: { steps: string[] }) {
  return (
    <ol className="list-decimal space-y-1.5 pl-6">
      {steps.map((step, i) => (
        <li key={i}>{step}</li>
      ))}
    </ol>
  );
}
