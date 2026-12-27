import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Sign-in settings" };

export default async function SignInSettingsPage() {
  await requireRole("admin");
  return <EmptyState title="Everyone signs in by email link">Sign-in with Microsoft or Google work accounts will be set up here later.</EmptyState>;
}
