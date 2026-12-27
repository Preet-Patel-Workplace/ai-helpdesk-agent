"use client";

import { useActionState } from "react";
import { invitePersonAction } from "@/actions/people-actions";
import { SubmitButton } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { RoleOptions } from "./role-options";

export function InviteForm() {
  const [result, formAction] = useActionState(invitePersonAction, {});

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1.5">
          <label htmlFor="invite-email" className="text-[15px] font-semibold">
            Work email
          </label>
          <input
            id="invite-email"
            name="email"
            type="email"
            required
            placeholder="name@company.com"
            className="field w-full"
          />
        </div>
        <div className="flex flex-[0_1_150px] flex-col gap-1.5">
          <label htmlFor="invite-role" className="text-[15px] font-semibold">
            Role
          </label>
          <select id="invite-role" name="role" className="field w-full">
            <RoleOptions />
          </select>
        </div>
        <SubmitButton>Send invite</SubmitButton>
      </div>
      <FormMessage result={result} />
    </form>
  );
}
