"use server";

// Adding, changing and retiring guides. Only IT staff and admins can do this.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import type { FormResult } from "@/components/ui/form-message";
import { requireRole } from "@/lib/current-user";
import { addGuide, changeGuide, setGuideRetired } from "@/lib/guides";

const guideFormat = z.object({
  title: z.string().trim().min(1, "Write a title.").max(120, "Use at most 120 characters for the title."),
  description: z
    .string()
    .trim()
    .min(1, "Write a short description.")
    .max(1500, "Use at most 1,500 characters for the description."),
  // The form has one step on each line. Empty lines are left out.
  steps: z
    .string()
    .transform((text) => text.split("\n").map((line) => line.trim()).filter((line) => line !== ""))
    .pipe(
      z
        .array(z.string().max(400, "Use at most 400 characters for each step."))
        .min(1, "Write at least one step.")
        .max(20, "Use at most 20 steps."),
    ),
  keywords: z.string().trim().max(300, "Use at most 300 characters for the other words."),
});

// guideId is null for a new guide.
export async function saveGuideAction(
  guideId: string | null,
  previous: FormResult,
  form: FormData,
): Promise<FormResult> {
  const user = await requireRole("it_staff");
  const result = guideFormat.safeParse(Object.fromEntries(form));
  if (!result.success) {
    return { error: result.error.issues[0].message };
  }

  let savedId = guideId;
  if (savedId === null) {
    savedId = await addGuide(user, result.data);
  } else if (!(await changeGuide(user, savedId, result.data))) {
    return { error: "That guide doesn't exist anymore." };
  }
  revalidatePath("/guides", "layout");
  redirect("/guides/" + savedId);
}

export async function setGuideRetiredAction(guideId: string, isRetired: boolean) {
  const user = await requireRole("it_staff");
  await setGuideRetired(user, guideId, isRetired);
  revalidatePath("/guides", "layout");
}
