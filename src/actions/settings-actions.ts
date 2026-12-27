"use server";

// The controls on Admin panel > Fix rules and Admin panel > Spending.

import { revalidatePath } from "next/cache";
import type { FormResult } from "@/components/ui/form-message";
import { requireRole } from "@/lib/current-user";
import { FIX_KINDS, FIX_LABELS, FIX_MODE_LABELS, FIX_MODES } from "@/lib/fixes/fix-options";
import { changeFixMode } from "@/lib/fixes/fix-rules";
import { changeLimit, MAX_LIMIT_DOLLARS } from "@/lib/spending";

export async function changeFixModeAction(newKind: string, newMode: string): Promise<FormResult> {
  const admin = await requireRole("admin");
  // An action can be called with any values, so accept only the known choices.
  const kind = FIX_KINDS.find((choice) => choice === newKind);
  const mode = FIX_MODES.find((choice) => choice === newMode);
  if (!kind || !mode || !(await changeFixMode(admin, kind, mode))) {
    return { error: "Choose one of the rules in the list." };
  }
  revalidatePath("/admin/rules");
  return { success: `Saved. ${FIX_LABELS[kind].name}: ${FIX_MODE_LABELS[mode].toLowerCase()}.` };
}

export async function changeLimitAction(previous: FormResult, form: FormData): Promise<FormResult> {
  const admin = await requireRole("admin");
  const text = String(form.get("limit")).trim();
  const limit = Number(text);
  // Only whole numbers: no minus sign, no point, no letters.
  if (!/^\d+$/.test(text) || limit > MAX_LIMIT_DOLLARS) {
    return { error: `Type a whole number from 0 to ${MAX_LIMIT_DOLLARS}.` };
  }
  await changeLimit(admin, limit);
  revalidatePath("/admin/spending");
  return { success: limit === 0 ? "Saved. The agent works without AI now." : `Saved. The limit is $${limit} a month.` };
}
