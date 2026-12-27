import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Fix rules" };

export default async function FixRulesPage() {
  await requireRole("admin");
  return <EmptyState title="No fixes to set rules for yet">You will choose here which fixes run by themselves, which need approval and which are off.</EmptyState>;
}
