"use client";

import { useActionState } from "react";
import { createKeyAction } from "@/actions/key-actions";
import { SubmitButton } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { CopyBox } from "./copy-box";

// Creates a key, and shows it once together with the command for Claude Code.
export function KeyForm({ address }: { address: string }) {
  const [result, formAction] = useActionState(createKeyAction, {});
  const command = `claude mcp add --transport http helpdesk ${address} --header "Authorization: Bearer ${result.key}"`;

  return (
    <div className="flex flex-col gap-5">
      <form action={formAction} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-0 flex-[0_1_320px] flex-col gap-1.5">
            <label htmlFor="key-name" className="text-[15px] font-semibold">
              Name of the app
            </label>
            <input
              id="key-name"
              name="name"
              required
              maxLength={40}
              autoComplete="off"
              placeholder="Claude on my laptop"
              className="field w-full"
            />
          </div>
          <SubmitButton>Create key</SubmitButton>
        </div>
        <FormMessage result={result} />
      </form>

      {result.key && (
        <section aria-label="Your new key" className="flex flex-col gap-5 rounded-[18px] border-2 border-field p-4 md:p-5">
          <p className="font-medium">
            Copy the key now, because it is shown only once. Anyone who has it can use the helpdesk as you, so don&apos;t
            share it.
          </p>
          <CopyBox label="Key" text={result.key} />
          <CopyBox label="Command for Claude Code" text={command} />
        </section>
      )}
    </div>
  );
}
