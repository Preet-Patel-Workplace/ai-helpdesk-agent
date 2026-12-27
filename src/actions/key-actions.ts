"use server";

// The form and buttons on the "AI apps" page.

import { revalidatePath } from "next/cache";
import * as z from "zod";
import type { FormResult } from "@/components/ui/form-message";
import { createKey, KeyError, removeKey } from "@/lib/access-keys";
import { requireRole } from "@/lib/current-user";

export type KeyResult = FormResult & { key?: string };

const nameFormat = z
  .string()
  .transform((text) => text.replaceAll("\0", "").trim())
  .pipe(z.string().min(1).max(40));

export async function createKeyAction(previous: KeyResult, form: FormData): Promise<KeyResult> {
  const user = await requireRole("employee");
  const name = nameFormat.safeParse(form.get("name"));
  if (!name.success) {
    return { error: "Type a name of up to 40 characters." };
  }
  try {
    const key = await createKey(user, name.data);
    revalidatePath("/connect");
    return { key: key };
  } catch (error) {
    if (error instanceof KeyError) {
      return { error: error.message };
    }
    throw error;
  }
}

export async function removeKeyAction(keyId: string) {
  const user = await requireRole("employee");
  // An action can be called with any values, so check them here too.
  if (typeof keyId === "string") {
    await removeKey(user, keyId);
  }
  revalidatePath("/connect");
}
