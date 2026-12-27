"use client";

import { useState, useTransition } from "react";
import { decideAction } from "@/actions/fix-actions";
import { mainButton, quietButton } from "@/components/ui/button";
import { FormMessage, type FormResult } from "@/components/ui/form-message";

// Approve and Reject. Both are turned off while the answer is being saved.
export function DecisionButtons({ requestId, title }: { requestId: string; title: string }) {
  const [result, setResult] = useState<FormResult>({});
  const [isSaving, startSaving] = useTransition();

  function decide(isApproved: boolean) {
    startSaving(async () => {
      setResult(await decideAction(requestId, isApproved));
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-label={"Approve: " + title}
          disabled={isSaving}
          onClick={() => decide(true)}
          className={mainButton}
        >
          Approve
        </button>
        <button
          type="button"
          aria-label={"Reject: " + title}
          disabled={isSaving}
          onClick={() => decide(false)}
          className={quietButton}
        >
          Reject
        </button>
      </div>
      <FormMessage result={result} />
    </div>
  );
}
