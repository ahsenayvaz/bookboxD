"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { Dictionary } from "@/i18n";
import { getActionI18n } from "@/i18n/action";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { type FormState, REVIEW_MAX_LENGTH } from "@/lib/validation";

const reviewSchema = (m: Dictionary["actions"]) =>
  z.object({
    body: z.string().trim().min(1, m.reviewEmpty).max(REVIEW_MAX_LENGTH, m.reviewMax(REVIEW_MAX_LENGTH)),
    published: z.boolean(),
  });

// ID-15: Rezension verfassen oder bearbeiten; „published = false“ speichert sie als privaten Entwurf
export async function saveReview(olid: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const { t } = await getActionI18n();
  const values = { body: String(formData.get("body") ?? "") };
  const parsed = reviewSchema(t.actions).safeParse({ body: values.body, published: formData.get("published") === "on" });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const entry = await prisma.libraryEntry.findFirst({
    where: { userId: user.id, book: { olid } },
    select: { bookId: true, status: true },
  });
  const existing = entry
    ? await prisma.review.findUnique({
        where: { userId_bookId: { userId: user.id, bookId: entry.bookId } },
        select: { id: true },
      })
    : null;

  // UC-04: Neue Rezensionen nur für gelesene Bücher; bestehende bleiben bearbeitbar
  if (!entry || (entry.status !== "READ" && !existing)) {
    return { error: t.actions.reviewMarkRead, values };
  }

  const { body, published } = parsed.data;
  await prisma.review.upsert({
    where: { userId_bookId: { userId: user.id, bookId: entry.bookId } },
    create: { userId: user.id, bookId: entry.bookId, body, published },
    update: { body, published },
  });

  refresh();
  return {
    success: published ? t.actions.reviewPublished : t.actions.reviewDraft,
    values: { body },
  };
}

export async function deleteReview(olid: string) {
  const user = await requireUser();
  await prisma.review.deleteMany({ where: { userId: user.id, book: { olid } } });
  refresh();
}
