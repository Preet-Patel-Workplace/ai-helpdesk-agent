import type { getHandover } from "@/lib/handover";

// Shown to IT staff on top of a ticket that they take over.
export function HandoverCard({ handover }: { handover: ReturnType<typeof getHandover> }) {
  return (
    <section aria-label="Handover" className="card flex flex-col gap-3">
      <h2 className="text-[22px]">Handover</h2>
      <dl className="grid gap-x-4 gap-y-1 [overflow-wrap:anywhere] md:grid-cols-[110px_minmax(0,1fr)] md:gap-y-2.5">
        <dt className="text-muted">Problem</dt>
        <dd className="mb-2 whitespace-pre-wrap md:mb-0">{handover.problem}</dd>
        <dt className="text-muted">Already tried</dt>
        <dd className="mb-2 md:mb-0">
          {handover.tried.length === 0 && "Nothing yet"}
          <ul>
            {handover.tried.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </dd>
        <dt className="text-muted">Next step</dt>
        <dd className="font-medium">{handover.nextStep}</dd>
      </dl>
    </section>
  );
}
