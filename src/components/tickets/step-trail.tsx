import { Icon } from "@/components/ui/icon";

export type Step = { title: string; detail: string; state: "done" | "waiting" };

// The round mark of a step, and the line to the next one. The trace page uses it too.
export function StepMarker({ state, nextState }: { state: Step["state"]; nextState?: Step["state"] }) {
  return (
    <>
      {state === "done" ? (
        <span className="flex size-7 flex-none items-center justify-center rounded-full bg-cable text-white">
          <Icon name="check" size={16} />
        </span>
      ) : (
        <span className="size-7 flex-none rounded-full border-4 border-amber" />
      )}
      {nextState && (
        <span
          className={`min-h-[18px] flex-1 border-l-4 ${
            nextState === "done" ? "border-cable" : "border-dotted border-amber"
          }`}
        />
      )}
    </>
  );
}

// Shows what the agent did, step by step. A solid line joins finished steps, and
// a dotted line means the agent is waiting for a person.
export function StepTrail({ steps }: { steps: Step[] }) {
  return (
    <ol>
      {steps.map((step, i) => {
        const next = steps[i + 1];
        return (
          <li key={i} className="flex gap-3.5">
            <span className="flex flex-col items-center">
              <StepMarker state={step.state} nextState={next?.state} />
            </span>
            <div className={next && "pb-[18px]"}>
              <div className="font-semibold">{step.title}</div>
              <div className="text-[15px] text-muted">{step.detail}</div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
