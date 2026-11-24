"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/db";
import { type FormState, REVIEW_MAX_LENGTH } from "@/lib/validation";

const reviewSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Die Rezension darf nicht leer sein.")
    .max(REVIEW_MAX_LENGTH, `Höchstens ${REVIEW_MAX_LENGTH.toLocaleString("de-DE")} Zeichen.`),
  published: z.boolean(),
});

// ID-15: Rezension verfassen oder bearbeiten; „published = false“ speichert sie als privaten Entwurf
export async function saveReview(olid: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = { body: String(formData.get("body") ?? "") };
  const parsed = reviewSchema.safeParse({ body: values.body, published: formData.get("published") === "on" });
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
    return { error: "Markiere das Buch zuerst als „Gelesen“, um es zu rezensieren.", values };
  }

  const { body, published } = parsed.data;
  await prisma.review.upsert({
    where: { userId_bookId: { userId: user.id, bookId: entry.bookId } },
    create: { userId: user.id, bookId: entry.bookId, body, published },
    update: { body, published },
  });

  refresh();
  return {
    success: published ? "Rezension veröffentlicht." : "Entwurf gespeichert – nur du kannst ihn sehen.",
    values: { body },
  };
}

export async function deleteReview(olid: string) {
  const user = await requireUser();
  await prisma.review.deleteMany({ where: { userId: user.id, book: { olid } } });
  refresh();
}
