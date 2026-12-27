import type { Metadata } from "next";
import { Page } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Guides" };

export default async function GuidesPage() {
  await requireRole("it_staff");
  return (
    <Page title="Guides" description="The how-to articles the agent answers from.">
      <EmptyState title="No guides yet">IT staff will add how-to articles here for the agent to use.</EmptyState>
    </Page>
  );
}
