"use client";

import { useActionState, useState, useTransition } from "react";
import { deleteReview, saveReview } from "@/actions/review";
import { formatDate, formatNumber } from "@/i18n";
import { useI18n } from "@/i18n/client";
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
  const { t, locale } = useI18n();

  if (review && !editing) {
    return (
      <div className="paper p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink-soft">
            {review.published ? (
              <span className="rounded-full bg-moss/15 px-2 py-0.5 font-semibold text-[#4c5a26]">{t.review.published}</span>
            ) : (
              <span className="rounded-full bg-ink/10 px-2 py-0.5 font-semibold text-ink-soft">{t.review.draft}</span>
            )}
            <span className="ml-2">{t.review.lastEdited(formatDate(review.updatedAt, locale))}</span>
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(true)} className="btn-ghost-ink px-3.5 py-1.5 text-xs">
              {t.review.edit}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                if (!confirm(t.review.confirmDelete)) return;
                startDelete(() => deleteReview(olid));
              }}
              className="btn-ghost-ink px-3.5 py-1.5 text-xs hover:border-[#8f2f1c] hover:text-[#8f2f1c]"
            >
              {deleting ? t.review.deleting : t.review.delete}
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
          {review ? t.review.editLabel : t.review.newLabel}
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
          placeholder={t.review.placeholder}
          className="field resize-y border-solid border-ink/15 bg-[repeating-linear-gradient(transparent_0,transparent_27px,rgb(58_38_24/0.12)_27px,rgb(58_38_24/0.12)_28px)] font-serif leading-7"
        />
        <div className="flex justify-between">
          <FieldError id="review-body-error" errors={errors?.body} />
          <span id="review-body-count" className="mt-1 ml-auto text-xs text-ink-soft tabular-nums">
            {formatNumber(length, locale)} / {formatNumber(REVIEW_MAX_LENGTH, locale)}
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
          {t.review.publicLabel}
        </label>
        <div className="flex gap-2">
          {review && (
            <button type="button" onClick={() => setEditing(false)} className="btn-ghost-ink px-4 py-2">
              {t.common.cancel}
            </button>
          )}
          <SubmitButton pendingText={t.common.saving}>{review ? t.common.save : t.review.saveNew}</SubmitButton>
        </div>
      </div>
    </form>
  );
}
