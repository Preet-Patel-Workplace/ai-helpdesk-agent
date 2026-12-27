"use client";

import { useActionState, useState } from "react";
import { saveGuideAction } from "@/actions/guide-actions";
import { mainButton } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { GuideText } from "@/lib/guides";

type GuideFormProps = {
  guideId: string | null; // null for a new guide
  guide?: GuideText;
};

// The form to write or change a guide.
export function GuideForm({ guideId, guide }: GuideFormProps) {
  const [result, formAction, isSaving] = useActionState(saveGuideAction.bind(null, guideId), {});
  // The text is kept here, so it isn't lost when the server finds a mistake.
  const [text, setText] = useState({
    title: guide?.title ?? "",
    description: guide?.description ?? "",
    steps: guide?.steps.join("\n") ?? "", // one step on each line
    keywords: guide?.keywords ?? "",
  });

  return (
    <form action={formAction} className="card flex max-w-[780px] flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="title" className="font-semibold">
          Title
        </label>
        <input
          id="title"
          name="title"
          required
          maxLength={120}
          value={text.title}
          onChange={(event) => setText({ ...text, title: event.target.value })}
          placeholder="Outlook closes on start"
          className="field w-full"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="description" className="font-semibold">
          When to use this guide, and anything people should know
        </label>
        <textarea
          id="description"
          name="description"
          required
          maxLength={1500}
          rows={3}
          value={text.description}
          onChange={(event) => setText({ ...text, description: event.target.value })}
          className="field w-full py-3"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="steps" className="font-semibold">
          Steps
        </label>
        <p id="steps-help" className="text-[15px] text-muted">
          Write each step on its own line. The numbers are added for you.
        </p>
        <textarea
          id="steps"
          name="steps"
          required
          rows={7}
          aria-describedby="steps-help"
          value={text.steps}
          onChange={(event) => setText({ ...text, steps: event.target.value })}
          className="field w-full py-3"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="keywords" className="font-semibold">
          Other words people use (optional)
        </label>
        <p id="keywords-help" className="text-[15px] text-muted">
          These help the agent to find this guide.
        </p>
        <input
          id="keywords"
          name="keywords"
          maxLength={300}
          aria-describedby="keywords-help"
          value={text.keywords}
          onChange={(event) => setText({ ...text, keywords: event.target.value })}
          placeholder="crash, freezes, mail"
          className="field w-full"
        />
      </div>
      <FormMessage result={result} />
      <div>
        <button type="submit" disabled={isSaving} className={mainButton}>
          Save guide
        </button>
      </div>
    </form>
  );
}
