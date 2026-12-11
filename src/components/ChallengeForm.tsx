"use client";

import { useActionState, useState } from "react";
import { removeChallenge, setChallengeGoal } from "@/actions/challenge";
import { useI18n } from "@/i18n/client";
import type { FormState } from "@/lib/validation";
import { FieldError, FormAlert } from "./FormMessages";
import { SubmitButton } from "./SubmitButton";

// ID-22: Leseziel festlegen, ändern oder entfernen
export function ChallengeForm({ year, goal }: { year: number; goal: number | null }) {
  const [open, setOpen] = useState(goal === null);
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await setChallengeGoal(prev, formData);
    if (result?.success) setOpen(false);
    return result;
  }, undefined);
  const errors = state?.fieldErrors;
  const { t } = useI18n();

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen(true)} className="btn-ghost-ink px-3.5 py-1.5 text-xs">
          {t.challenge.change}
        </button>
        <form action={removeChallenge}>
          <SubmitButton pendingText="…" className="btn-ghost-ink px-3.5 py-1.5 text-xs">
            {t.challenge.remove}
          </SubmitButton>
        </form>
        {state?.success && <span className="text-xs text-[#4c5a26]">{state.success}</span>}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-2">
      <FormAlert error={state?.error} />
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <label htmlFor="challenge-goal" className="field-label">
            {t.challenge.question(year)}
          </label>
          <input
            id="challenge-goal"
            name="goal"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            required
            placeholder={t.challenge.placeholder}
            defaultValue={state?.values?.goal ?? goal ?? ""}
            aria-invalid={!!errors?.goal}
            aria-describedby="challenge-goal-error"
            className="field tabular-nums"
          />
        </div>
        {goal !== null && (
          <button type="button" onClick={() => setOpen(false)} className="btn-ghost-ink shrink-0 px-4 py-2">
            {t.common.cancel}
          </button>
        )}
        <SubmitButton pendingText="…" className="btn-primary shrink-0 px-4 py-2">
          {goal === null ? t.challenge.set : t.common.save}
        </SubmitButton>
      </div>
      <FieldError id="challenge-goal-error" errors={errors?.goal} />
    </form>
  );
}
