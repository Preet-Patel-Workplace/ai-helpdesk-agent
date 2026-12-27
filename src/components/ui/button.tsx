"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

const BASE_STYLE =
  "inline-flex min-h-[50px] items-center justify-center rounded-full border-2 px-6 font-semibold disabled:opacity-60";

// Three looks. Use them as classes on a <button> or a <Link>.
export const mainButton = `${BASE_STYLE} border-lime bg-lime text-panel`;
export const quietButton = `${BASE_STYLE} border-field text-ink`;
export const panelButton = `${BASE_STYLE} border-panel-line text-white`; // on dark green

type SubmitButtonProps = {
  className?: string;
  name?: string;
  value?: string;
  children: ReactNode;
};

// A form's submit button. It is turned off while the form is being sent, so it
// can't be pressed twice.
export function SubmitButton({ className = mainButton, name, value, children }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={className}>
      {children}
    </button>
  );
}
