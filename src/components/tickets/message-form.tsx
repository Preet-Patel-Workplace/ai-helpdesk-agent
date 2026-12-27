"use client";

import { type KeyboardEvent, useActionState, useRef, useState } from "react";
import { mainButton } from "@/components/ui/button";
import { FormMessage, type FormResult } from "@/components/ui/form-message";
import { EmployeeBubble } from "./bubbles";

type MessageFormProps = {
  action: (previous: FormResult, form: FormData) => Promise<FormResult>;
  label: string;
  placeholder: string;
  examples?: string[]; // buttons that fill in a sample problem
  agentAnswers: boolean; // shows "Checking the guides" while waiting
};

// The box to write a message in. Used for a new problem and for replies.
export function MessageForm({ action, label, placeholder, examples = [], agentAnswers }: MessageFormProps) {
  const [text, setText] = useState("");
  const [result, formAction, isSending] = useActionState(send, {});
  const form = useRef<HTMLFormElement>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);

  async function send(previous: FormResult, formData: FormData): Promise<FormResult> {
    const newResult = await action(previous, formData);
    if (!newResult.error) {
      setText(""); // after an error the text stays, so nobody has to type it again
    }
    return newResult;
  }

  // Enter sends the message, and Shift + Enter starts a new line. isComposing is
  // true while someone picks a character, for example in Japanese.
  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!isSending) {
        form.current?.requestSubmit();
      }
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {examples.length > 0 && !isSending && (
        <div className="flex flex-wrap gap-2">
          {examples.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setText(example);
                textBox.current?.focus();
              }}
              className="min-h-[46px] rounded-full border-2 border-line bg-surface px-[18px] py-1.5 text-left text-[15px] font-medium hover:border-field"
            >
              {example}
            </button>
          ))}
        </div>
      )}

      {isSending && <EmployeeBubble text={text} />}
      <div role="status">{isSending && agentAnswers && <WorkingCard />}</div>

      <form
        ref={form}
        action={formAction}
        className={`flex-col gap-3 ${isSending && agentAnswers ? "hidden" : "flex"}`}
      >
        <FormMessage result={result} />
        <label htmlFor="message" className="text-[15px] font-semibold">
          {label}
        </label>
        <textarea
          ref={textBox}
          id="message"
          name="message"
          required
          maxLength={2000}
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="field w-full resize-y py-3"
        />
        <div>
          <button type="submit" disabled={isSending} className={mainButton}>
            Send
          </button>
        </div>
      </form>
    </div>
  );
}

function WorkingCard() {
  return (
    <div className="card flex items-center gap-4">
      <span className="flex gap-1.5" aria-hidden="true">
        <span className="working-dot size-3 rounded-full bg-cable" />
        <span className="working-dot size-3 rounded-full bg-cable [animation-delay:0.2s]" />
        <span className="working-dot size-3 rounded-full bg-cable [animation-delay:0.4s]" />
      </span>
      <div>
        <div className="font-semibold">Checking the company guides</div>
        <div className="text-[15px] text-muted">This can take up to half a minute.</div>
      </div>
    </div>
  );
}
