"use client";

import { useState } from "react";
import { quietButton } from "@/components/ui/button";

// A text to copy into another program, with a button that copies it.
export function CopyBox({ label, text }: { label: string; text: string }) {
  const [message, setMessage] = useState("");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied.");
    } catch {
      setMessage("Your browser didn't allow it. Select the text and copy it yourself.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-[15px] font-semibold">{label}</h3>
      <code className="rounded-[14px] bg-page px-4 py-3 font-mono text-sm [overflow-wrap:anywhere]">{text}</code>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={handleCopy} aria-label={"Copy: " + label} className={quietButton}>
          Copy
        </button>
        <span role="status">{message}</span>
      </div>
    </div>
  );
}
