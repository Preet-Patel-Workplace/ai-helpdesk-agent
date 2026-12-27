"use client";

import { useActionState } from "react";
import { changeLimitAction } from "@/actions/settings-actions";
import { SubmitButton } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";

export function LimitForm({ limitDollars }: { limitDollars: number }) {
  const [result, formAction] = useActionState(changeLimitAction, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-[180px] flex-col gap-1.5">
          <label htmlFor="limit" className="text-[15px] font-semibold">
            Limit in US dollars
          </label>
          {/* The key puts the saved number in the field after each change. */}
          <input
            key={limitDollars}
            id="limit"
            name="limit"
            type="text"
            inputMode="numeric"
            required
            maxLength={4}
            defaultValue={limitDollars}
            className="field w-full"
          />
        </div>
        <SubmitButton>Save limit</SubmitButton>
      </div>
      <FormMessage result={result} />
    </form>
  );
}
