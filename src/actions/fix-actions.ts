"use server";

// The buttons on the Approvals page, and the code form on a ticket.

import { revalidatePath } from "next/cache";
import * as z from "zod";
import type { FormResult } from "@/components/ui/form-message";
import { requireRole } from "@/lib/current-user";
import { checkResetCode, decideRequest, FixError } from "@/lib/fixes/requests";

export async function decideAction(requestId: string, isApproved: boolean): Promise<FormResult> {
  const user = await requireRole("it_staff");
  // An action can be called with any values, so check them here too.
  if (typeof requestId !== "string" || typeof isApproved !== "boolean") {
    return { error: "Choose Approve or Reject." };
  }
  try {
    await decideRequest(user, requestId, isApproved);
  } catch (error) {
    if (error instanceof FixError) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath("/", "layout"); // the request also shows on the ticket and in lists
  return {};
}

const codeFormat = z.string().trim().regex(/^\d{6}$/);

export async function checkCodeAction(
  requestId: string,
  previous: FormResult,
  form: FormData,
): Promise<FormResult> {
  const user = await requireRole("employee");
  const code = codeFormat.safeParse(form.get("code"));
  if (!code.success || typeof requestId !== "string") {
    return { error: "Type the six digits from your phone." };
  }
  const problem = await checkResetCode(user, requestId, code.data);
  if (problem) {
    return { error: problem };
  }
  revalidatePath("/", "layout");
  return {};
}
