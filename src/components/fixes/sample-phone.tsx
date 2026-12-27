// The employee's phone in the simulated company. In a real company this message
// would arrive on a real phone and would never be shown here.

export function SamplePhone({ message }: { message: string }) {
  return (
    <section
      aria-label="Your sample phone"
      className="flex max-w-[380px] flex-col gap-2 rounded-[24px] border-2 border-dashed border-field p-4"
    >
      <h2 className="font-sans text-[15px] font-semibold tracking-normal">Your phone (sample)</h2>
      <p className="rounded-[16px] bg-surface px-4 py-3 [overflow-wrap:anywhere]">{message}</p>
      <p className="text-sm text-muted">This company is simulated, so its text messages appear here.</p>
    </section>
  );
}
