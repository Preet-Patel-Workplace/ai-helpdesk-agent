"use client";

import { useActionState, useState } from "react";
import { invitePersonAction } from "@/actions/people-actions";
import { SubmitButton } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { FormMessage, type FormResult } from "@/components/ui/form-message";
import { ROLE_OPTIONS } from "@/lib/roles";

export function InviteForm({ isDemo }: { isDemo: boolean }) {
  const [role, setRole] = useState("employee");
  const [result, formAction] = useActionState(sendInvite, {});

  async function sendInvite(previous: FormResult, form: FormData): Promise<FormResult> {
    const newResult = await invitePersonAction(previous, form);
    if (newResult.success) {
      setRole("employee"); // so the next person isn't made an admin by accident
    }
    return newResult;
  }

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
          <Dropdown id="invite-role" name="role" options={ROLE_OPTIONS} value={role} onChange={setRole} />
        </div>
        <SubmitButton>{isDemo ? "Add to demo" : "Send invite"}</SubmitButton>
      </div>
      <FormMessage result={result} />
    </form>
  );
}
