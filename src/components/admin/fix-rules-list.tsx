"use client";

import { useState, useTransition } from "react";
import { changeFixModeAction } from "@/actions/settings-actions";
import { Dropdown } from "@/components/ui/dropdown";
import { FormMessage, type FormResult } from "@/components/ui/form-message";
import {
  FIX_LABELS,
  FIX_MODE_LABELS,
  type FixKind,
  type FixMode,
  getAllowedModes,
} from "@/lib/fixes/fix-options";

// One dropdown for each fix. A choice is saved right away.
export function FixRulesList({ rules }: { rules: { kind: FixKind; mode: FixMode }[] }) {
  const [result, setResult] = useState<FormResult>({});
  const [isSaving, startSaving] = useTransition();

  function handleChange(kind: FixKind, mode: string) {
    startSaving(async () => {
      setResult(await changeFixModeAction(kind, mode));
    });
  }

  return (
    <div>
      <FormMessage result={result} />
      <ul>
        {rules.map((rule) => {
          const { name, note } = FIX_LABELS[rule.kind];
          const options = getAllowedModes(rule.kind).map((mode) => ({ value: mode, label: FIX_MODE_LABELS[mode] }));
          return (
            <li
              key={rule.kind}
              className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-line py-4 first:border-t-0"
            >
              <div className="min-w-0 flex-[1_1_240px]">
                <div className="font-semibold">{name}</div>
                <div className="text-[15px] text-muted">{note}</div>
              </div>
              <div className="w-[190px]">
                <Dropdown
                  label={"Rule for: " + name}
                  options={options}
                  value={rule.mode}
                  disabled={isSaving}
                  onChange={(mode) => handleChange(rule.kind, mode)}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
