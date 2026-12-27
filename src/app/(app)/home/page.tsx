// Not a real page. It sends each person to the first page for their role.

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/current-user";
import { getHomePage } from "@/lib/roles";

export default async function HomePage() {
  const user = await requireRole("employee");
  redirect(getHomePage(user.role));
}
