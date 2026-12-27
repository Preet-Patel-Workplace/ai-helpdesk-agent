import type { Metadata } from "next";
import { Page } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Report a problem" };

export default async function ChatPage() {
  await requireRole("employee");
  return (
    <Page title="What can we fix?" description="Describe the problem in your own words.">
      <EmptyState title="The chat isn't connected yet">You will be able to report a problem here and follow each step of the fix.</EmptyState>
    </Page>
  );
}
