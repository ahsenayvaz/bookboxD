import "server-only";
import { prisma } from "./db";
import { getBook } from "./openlibrary";

// Lokale Kopie des Buches holen – nur beim ersten Kontakt wird Open Library abgefragt (NFA-05)
export async function ensureBook(olid: string) {
  const existing = await prisma.book.findUnique({ where: { olid } });
  if (existing) return existing;

  const details = await getBook(olid);
  if (!details) return null;
  return prisma.book.upsert({
    where: { olid },
    create: {
      olid,
      title: details.title,
      authors: details.authors,
      coverId: details.coverId,
      pageCount: details.pageCount,
      publishedYear: details.publishedYear,
    },
    update: {},
  });
}
