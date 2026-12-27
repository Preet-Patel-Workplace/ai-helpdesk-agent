"use client";

import { useActionState } from "react";
import { requestSignInLink } from "@/actions/auth-actions";
import { SubmitButton } from "@/components/ui/button";
import { FormMessage, type FormResult } from "@/components/ui/form-message";

type SignInFormProps = {
  email?: string; // filled in when the person comes from an invite email
  problem?: string; // a message to show before anything is typed
};

export function SignInForm({ email, problem }: SignInFormProps) {
  const startResult: FormResult = { error: problem };
  const [result, formAction] = useActionState(requestSignInLink, startResult);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormMessage result={result} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="font-semibold">
          Work email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={email}
          placeholder="name@company.com"
          className="field w-full"
        />
      </div>
      <SubmitButton>Email me a sign-in link</SubmitButton>
    </form>
  );
}
