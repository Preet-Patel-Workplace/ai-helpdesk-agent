import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Spending" };

export default async function SpendingPage() {
  await requireRole("admin");
  return <EmptyState title="No AI spending yet">You will set a monthly limit for the agent here.</EmptyState>;
}
