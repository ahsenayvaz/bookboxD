"use client";

import { useActionState, useState, useTransition } from "react";
import { deleteReview, saveReview } from "@/actions/review";
import { type FormState, REVIEW_MAX_LENGTH } from "@/lib/validation";
import { FieldError, FormAlert } from "./FormMessages";
import { SubmitButton } from "./SubmitButton";

type Props = {
  olid: string;
  review: { body: string; published: boolean; updatedAt: Date } | null;
};

// ID-15: Rezension schreiben, bearbeiten, veröffentlichen oder löschen
export function ReviewForm({ olid, review }: Props) {
  const [editing, setEditing] = useState(!review);
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveReview(olid, prev, formData);
    // nach erfolgreichem Speichern wieder die Leseansicht zeigen
    if (result?.success) setEditing(false);
    return result;
  }, undefined);
  const [length, setLength] = useState(review?.body.length ?? 0);
  const [deleting, startDelete] = useTransition();
  const errors = state?.fieldErrors;

  if (review && !editing) {
    return (
      <div className="paper p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink-soft">
            {review.published ? (
              <span className="rounded-full bg-moss/15 px-2 py-0.5 font-semibold text-[#4c5a26]">Veröffentlicht</span>
            ) : (
              <span className="rounded-full bg-ink/10 px-2 py-0.5 font-semibold text-ink-soft">Entwurf · nur für dich</span>
            )}
            <span className="ml-2">zuletzt bearbeitet am {review.updatedAt.toLocaleDateString("de-DE")}</span>
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(true)} className="btn-ghost-ink px-3.5 py-1.5 text-xs">
              Bearbeiten
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                if (!confirm("Möchtest du deine Rezension wirklich löschen?")) return;
                startDelete(() => deleteReview(olid));
              }}
              className="btn-ghost-ink px-3.5 py-1.5 text-xs hover:border-[#8f2f1c] hover:text-[#8f2f1c]"
            >
              {deleting ? "Wird gelöscht …" : "Löschen"}
            </button>
          </div>
        </div>
        <FormAlert success={state?.success} />
        <p className="mt-3 font-serif leading-relaxed whitespace-pre-line text-ink">{review.body}</p>
      </div>
    );
  }

  return (
    <form action={formAction} className="paper space-y-4 p-5">
      <FormAlert error={state?.error} success={errors ? undefined : state?.success} />
      <div>
        <label htmlFor="review-body" className="field-label">
          {review ? "Rezension bearbeiten" : "Was hast du beim Lesen gedacht?"}
        </label>
        <textarea
          id="review-body"
          name="body"
          rows={6}
          required
          maxLength={REVIEW_MAX_LENGTH}
          defaultValue={state?.values?.body ?? review?.body ?? ""}
          onChange={(e) => setLength(e.target.value.length)}
          aria-invalid={!!errors?.body}
          aria-describedby="review-body-error review-body-count"
          placeholder="Was hat dich berührt, überrascht oder gelangweilt?"
          className="field resize-y border-solid border-ink/15 bg-[repeating-linear-gradient(transparent_0,transparent_27px,rgb(58_38_24/0.12)_27px,rgb(58_38_24/0.12)_28px)] font-serif leading-7"
        />
        <div className="flex justify-between">
          <FieldError id="review-body-error" errors={errors?.body} />
          <span id="review-body-count" className="mt-1 ml-auto text-xs text-ink-soft tabular-nums">
            {length.toLocaleString("de-DE")} / {REVIEW_MAX_LENGTH.toLocaleString("de-DE")}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            name="published"
            defaultChecked={review?.published ?? true}
            className="h-4 w-4 accent-terracotta"
          />
          Öffentlich auf der Buchseite zeigen
        </label>
        <div className="flex gap-2">
          {review && (
            <button type="button" onClick={() => setEditing(false)} className="btn-ghost-ink px-4 py-2">
              Abbrechen
            </button>
          )}
          <SubmitButton pendingText="Wird gespeichert …">{review ? "Speichern" : "Rezension speichern"}</SubmitButton>
        </div>
      </div>
    </form>
  );
}
