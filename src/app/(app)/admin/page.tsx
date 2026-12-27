import { redirect } from "next/navigation";
import { requireRole } from "@/lib/current-user";

// The admin panel opens on the People tab.
export default async function AdminPage() {
  await requireRole("admin");
  redirect("/admin/people");
}
