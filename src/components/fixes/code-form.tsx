"use client";

import { useActionState } from "react";
import { checkCodeAction } from "@/actions/fix-actions";
import { SubmitButton } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";

// The box for the six-digit code before a password reset.
export function CodeForm({ requestId }: { requestId: string }) {
  const [result, formAction] = useActionState(checkCodeAction.bind(null, requestId), {});
  return (
    <form action={formAction} className="card flex flex-col gap-3">
      <label htmlFor="code" className="text-[15px] font-semibold">
        Six-digit code from your phone
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id="code"
          name="code"
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          title="Six digits"
          className="field w-[150px] font-mono tracking-[0.2em]"
        />
        <SubmitButton>Check code</SubmitButton>
      </div>
      <FormMessage result={result} />
    </form>
  );
}
