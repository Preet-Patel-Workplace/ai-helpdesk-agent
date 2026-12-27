// The message shown after a form is sent. Every action returns a FormResult.

export type FormResult = { error?: string; success?: string };

export function FormMessage({ result }: { result: FormResult }) {
  const text = result.error || result.success;
  const colors = result.error ? "bg-problem text-problem-ink" : "bg-page text-ink";

  // The outer div is always on the page. With role="status", a screen reader
  // then reads the message out loud as soon as it appears.
  return (
    <div role="status">
      {text && <p className={`rounded-[14px] px-4 py-3 font-medium break-words ${colors}`}>{text}</p>}
    </div>
  );
}
