import type { Metadata } from "next";
import { reportProblemAction } from "@/actions/ticket-actions";
import { Page } from "@/components/layout/page";
import { MessageForm } from "@/components/tickets/message-form";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Report a problem" };

// The agent may need a while. This lets Vercel wait up to two minutes for it.
export const maxDuration = 120;

const EXAMPLES = ["My Outlook keeps crashing", "I am locked out of my account", "I need access to the Finance drive", "I forgot my password"];

export default async function ChatPage() {
  await requireRole("employee");
  return (
    <Page title="What can we fix?" description="Pick an example, or describe the problem in your own words.">
      <div className="max-w-[780px]">
        <MessageForm
          action={reportProblemAction}
          label="Your message"
          placeholder="My printer won't print"
          examples={EXAMPLES}
          agentAnswers
        />
      </div>
    </Page>
  );
}
