// The parts of the trace page: the summary on top, and one card for each message
// with the steps behind it.

import type { ReactNode } from "react";
import { LocalTime } from "@/components/ui/local-time";
import { formatCost, formatMilliseconds } from "@/lib/format";
import { STEP_KIND_LABELS, type StepKind } from "@/lib/ticket-options";
import type { getTrace, TraceEntry, TraceStep } from "@/lib/trace";
import { StepMarker } from "./step-trail";

type Summary = Awaited<ReturnType<typeof getTrace>>["summary"];

export function TraceSummary({ summary }: { summary: Summary }) {
  return (
    <section aria-label="Summary" className="card flex flex-col gap-3">
      <h2 className="text-[22px]">In short</h2>
      <dl className="grid gap-x-4 gap-y-1 [overflow-wrap:anywhere] md:grid-cols-[150px_minmax(0,1fr)] md:gap-y-2.5">
        <SummaryLine label="Now">{summary.result}</SummaryLine>
        <SummaryLine label="Last agent step">{summary.lastAction}</SummaryLine>
        {summary.reason && <SummaryLine label="Why">{summary.reason}</SummaryLine>}
        <SummaryLine label="Agent's time">{formatMilliseconds(summary.totalMs)}</SummaryLine>
        <SummaryLine label="AI cost">
          {summary.usedAi ? formatCost(summary.costMicros) : "Nothing, this ticket used no AI"}
        </SummaryLine>
      </dl>
    </section>
  );
}

function SummaryLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="mb-2 md:mb-0">{children}</dd>
    </>
  );
}

export function TraceCard({ entry }: { entry: TraceEntry }) {
  return (
    <section aria-label={entry.heading} className="card flex flex-col gap-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl">{entry.heading}</h2>
        <span className="text-[15px] text-muted">
          <LocalTime date={entry.time.toISOString()} />
        </span>
      </div>
      {entry.text && <p className="rounded-[18px] bg-page px-5 py-3.5 whitespace-pre-wrap">{entry.text}</p>}
      {entry.steps.length > 0 && (
        <ol>
          {entry.steps.map((step, i) => (
            <TraceStepItem key={step.id} step={step} nextState={entry.steps[i + 1]?.state} />
          ))}
        </ol>
      )}
    </section>
  );
}

const KIND_STYLES: Record<StepKind, string> = {
  read: "bg-page text-ink",
  decide: "bg-ready text-ready-ink",
  act: "bg-panel text-white",
  person: "bg-waiting text-waiting-ink",
};

function TraceStepItem({ step, nextState }: { step: TraceStep; nextState?: TraceStep["state"] }) {
  // For example "1.2 s · claude-haiku-5-5 · 900 tokens in, 120 out · $0.001"
  const numbers: string[] = [];
  if (step.durationMs !== null) {
    numbers.push(formatMilliseconds(step.durationMs));
  }
  if (step.model) {
    numbers.push(step.model, `${step.inputTokens} tokens in, ${step.outputTokens} out`, formatCost(step.costMicros));
  }

  return (
    <li className="flex gap-3.5">
      <span className="flex flex-col items-center">
        <StepMarker state={step.state} nextState={nextState} />
      </span>
      <div className={`flex min-w-0 flex-1 flex-col gap-1 ${nextState ? "pb-6" : ""}`}>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-semibold">{step.title}</span>
          {step.kind && (
            <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${KIND_STYLES[step.kind]}`}>
              {STEP_KIND_LABELS[step.kind]}
            </span>
          )}
        </div>
        <div className="text-[15px] text-muted">{step.detail}</div>
        {step.reason && (
          <p>
            <span className="font-semibold">Why: </span>
            {step.reason}
          </p>
        )}
        {step.facts.length > 0 && (
          <ul className="list-disc pl-5 text-[15px] marker:text-muted">
            {step.facts.map((fact, i) => (
              <li key={i}>{fact}</li>
            ))}
          </ul>
        )}
        {numbers.length > 0 && <div className="font-mono text-[13px] text-muted">{numbers.join(" · ")}</div>}
      </div>
    </li>
  );
}
