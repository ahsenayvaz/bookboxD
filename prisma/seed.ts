// Demo-Daten für BookBoxD: Bücher aus Open Library, Demo-Leser mit Regalen, Bewertungen, Rezensionen,
// Lese-Streaks, Reading Challenges, Follows und Stimmen für das Buch des Monats.
//
//   npm run db:seed            Demo-Daten anlegen bzw. neu erzeugen (idempotent)
//   npm run db:seed -- --reset Nur die Demo-Nutzer (und damit alle ihre Daten) entfernen
//
// Echte Nutzer werden nicht verändert. Einzige Ausnahme: Gibt es den Testnutzer „test“, folgt er einigen
// Demo-Lesern und bekommt ein kleines Regal, damit Feed, „Ähnliche Leser“ und Profil etwas zeigen.
// Alle Demo-Nutzer haben E-Mail-Adressen unter @example.com und das Passwort „demo1234“.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import type { ReadingStatus } from "../src/generated/prisma/enums";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }),
});

const DEMO_DOMAIN = "@example.com";
const DEMO_PASSWORD = "demo1234";
const TEST_USERNAME = "test";
const TIME_ZONE = "Europe/Istanbul";

// ───────────── Bücher (Titel + Autor → Open-Library-Suche; optional eigener Suchbegriff) ─────────────
// query kann auch eine feste Open-Library-Werk-ID sein (OL…W), wenn die Suche eine Sonderausgabe liefert
const BOOKS: [title: string, author: string, query?: string][] = [
  ["Kürk Mantolu Madonna", "Sabahattin Ali"],
  ["Tutunamayanlar", "Oğuz Atay"],
  ["İnce Memed", "Yaşar Kemal"],
  ["Benim Adım Kırmızı", "Orhan Pamuk"],
  ["Saatleri Ayarlama Enstitüsü", "Ahmet Hamdi Tanpınar", "OL19704278W"],
  ["Masumiyet Müzesi", "Orhan Pamuk"],
  ["Die Verwandlung", "Franz Kafka"],
  ["Der Process", "Franz Kafka"],
  ["Siddhartha", "Hermann Hesse"],
  ["Der Steppenwolf", "Hermann Hesse"],
  ["Das Parfum", "Patrick Süskind"],
  ["Der Vorleser", "Bernhard Schlink"],
  ["Momo", "Michael Ende"],
  ["Die unendliche Geschichte", "Michael Ende"],
  ["Tschick", "Wolfgang Herrndorf"],
  ["Effi Briest", "Theodor Fontane"],
  ["Der Name der Rose", "Umberto Eco", "Il nome della rosa Umberto Eco"],
  ["1984", "George Orwell"],
  ["Animal Farm", "George Orwell"],
  ["Pride and Prejudice", "Jane Austen"],
  ["The Great Gatsby", "F. Scott Fitzgerald"],
  ["To Kill a Mockingbird", "Harper Lee"],
  ["The Hobbit", "J.R.R. Tolkien"],
  ["Harry Potter and the Philosopher's Stone", "J.K. Rowling"],
  ["Dune", "Frank Herbert"],
  ["Le Petit Prince", "Antoine de Saint-Exupéry"],
  ["Cien años de soledad", "Gabriel García Márquez"],
  ["Crime and Punishment", "Fyodor Dostoevsky", "OL166894W"],
  ["The Alchemist", "Paulo Coelho", "OL796465W"],
  ["Norwegian Wood", "Haruki Murakami", "OL2625457W"],
  ["The Book Thief", "Markus Zusak"],
  ["Brave New World", "Aldous Huxley"],
  ["Fahrenheit 451", "Ray Bradbury"],
  ["Sapiens", "Yuval Noah Harari"],
  ["The Catcher in the Rye", "J.D. Salinger"],
  ["Jane Eyre", "Charlotte Brontë"],
  ["Anna Karenina", "Leo Tolstoy", "OL267096W"],
  ["The Name of the Wind", "Patrick Rothfuss"],
  ["Klara and the Sun", "Kazuo Ishiguro"],
  ["The Midnight Library", "Matt Haig"],
];

// ───────────── Demo-Leser ─────────────
const USERS: { username: string; bio: string; favorites: string[]; goal: number | null }[] = [
  { username: "lesefuchs", bio: "Abends mit Tee und Krimi auf dem Sofa. Lieblingsautor: Kafka.", favorites: ["Kafka", "Hesse", "Eco"], goal: 30 },
  { username: "kitapkurdu", bio: "Kitapsız geçen gün kayıp gündür. Türk klasikleri tutkunu.", favorites: ["Sabahattin Ali", "Oğuz Atay", "Tanpınar", "Pamuk"], goal: 40 },
  { username: "mira.liest", bio: "Fantasy, Fernweh und viel zu viele angefangene Bücher.", favorites: ["Ende", "Tolkien", "Rothfuss", "Rowling"], goal: 24 },
  { username: "deniz_okur", bio: "Distopya ve bilimkurgu. Her ay en az iki kitap.", favorites: ["Orwell", "Huxley", "Bradbury", "Herbert"], goal: 24 },
  { username: "jonas_reads", bio: "Classics & coffee. Slowly working through the canon.", favorites: ["Austen", "Fitzgerald", "Tolstoy", "Brontë"], goal: 20 },
  { username: "selin.sayfa", bio: "Sayfa sayfa dünyayı geziyorum. Márquez hayranı.", favorites: ["Márquez", "Murakami", "Coelho"], goal: 18 },
  { username: "paul_pageturner", bio: "Ich lese im Zug, in der Mensa und manchmal sogar in Vorlesungen.", favorites: ["Herrndorf", "Schlink", "Süskind"], goal: 15 },
  { username: "elif_kitap", bio: "Psikolojik romanlar ve uzun kış geceleri.", favorites: ["Dostoevsky", "Atay", "Tolstoy"], goal: 12 },
  { username: "lena_leseratte", bio: "Leseratte seit der Grundschule. Momo hat alles verändert.", favorites: ["Ende", "Zusak", "Saint-Exupéry"], goal: 36 },
  { username: "can_okuyor", bio: "Tarih ve bilim kitapları, arada bir roman.", favorites: ["Harari", "Orwell", "Kemal"], goal: 10 },
  { username: "nora_novels", bio: "Contemporary fiction and the occasional tearjerker.", favorites: ["Ishiguro", "Haig", "Zusak"], goal: 25 },
  { username: "ben_buecherwurm", bio: "Bücherwurm mit Hang zu dicken Wälzern.", favorites: ["Eco", "Tolstoy", "Dostoevsky", "Mann"], goal: null },
];

// ───────────── Rezensionen (Buchtitel-Teil → Texte) ─────────────
const REVIEWS: Record<string, string[]> = {
  "Kürk Mantolu Madonna": [
    "Raif Efendi'nin sessizliğinin altında bu kadar büyük bir aşk olduğunu kim tahmin ederdi? Her okuyuşta başka bir yerinde takılıyorum.",
    "Kurz, leise und trotzdem eines der traurigsten Bücher, die ich kenne. Die Briefszenen in Berlin haben mich völlig erwischt.",
  ],
  Tutunamayanlar: ["Zor ama ödüllendirici bir kitap. Selim Işık'ın günlükleri bir süre aklımdan çıkmadı."],
  "Die Verwandlung": [
    "Gregor wacht als Käfer auf und die Familie sorgt sich vor allem um die Miete. Bitterböse und erschreckend aktuell.",
    "Las es zum dritten Mal – diesmal mit Blick auf die Schwester. Ein ganz anderes Buch.",
  ],
  Siddhartha: ["Ruhig wie ein Fluss. Kein Buch für einen Abend, eher eines, das man ein Leben lang mitnimmt."],
  "Das Parfum": ["Grenouille ist abstoßend und faszinierend zugleich. Man riecht das Paris des 18. Jahrhunderts förmlich."],
  Momo: [
    "Die grauen Herren sind heute aktueller denn je. Ein Kinderbuch, das man als Erwachsene noch dringender braucht.",
    "Habe es meiner Nichte vorgelesen und selbst am meisten mitgenommen.",
  ],
  Tschick: ["Roadtrip im Lada durch Brandenburg – lustig, rührend und viel zu schnell vorbei."],
  "Der Name der Rose": ["Ein Krimi im Kloster, der nebenbei eine ganze Bibliothek über das Mittelalter enthält. Die Latein-Stellen habe ich teilweise überblättert."],
  "1984": [
    "Still the most unsettling book I've read. Room 101 lives rent-free in my head.",
    "Her okuduğumda daha az kurgu gibi geliyor. Newspeak bölümleri muhteşem.",
  ],
  "Animal Farm": ["Kurz und gnadenlos. Alle Tiere sind gleich, aber manche sind gleicher."],
  "Pride and Prejudice": ["Elizabeth Bennet remains the wittiest heroine in English literature. Comfort read of the year."],
  "The Great Gatsby": ["Beautiful sentences, hollow people – which is exactly the point."],
  "The Hobbit": ["Gemütlicher Einstieg nach Mittelerde. Bilbo ist der Held, den man beim Tee sein möchte."],
  Dune: ["Distopya sevenler için başyapıt. Dünya kurgusu inanılmaz, ilk 100 sayfaya sabredin."],
  "Le Petit Prince": ["On ne voit bien qu'avec le cœur – und trotzdem jedes Mal Tränen beim Fuchs."],
  "Cien años de soledad": ["Macondo'da kaybolmak için soy ağacını not almak şart. Büyülü gerçekçiliğin zirvesi."],
  "Crime and Punishment": ["Raskolnikov'un vicdan azabını sayfalar boyunca hissettim. Yorucu ama unutulmaz."],
  "The Book Thief": ["Narrated by Death and somehow full of warmth. I cried on a train."],
  "Norwegian Wood": ["Melankolik ve yumuşak. Murakami'nin en gerçekçi romanı bence."],
  "Klara and the Sun": ["Quiet, strange and tender. Klara sees the world more clearly than the humans do."],
  "The Midnight Library": ["Ein schönes Gedankenspiel über verpasste Chancen – genau das Richtige für graue Novembertage."],
  Sapiens: ["Bilişsel devrim bölümü ufuk açıcı. Bazı genellemeler tartışmalı ama çok keyifli."],
};

// ───────────── Hilfsfunktionen ─────────────
// Deterministischer Zufall, damit wiederholte Seeds dieselben Daten liefern
let seed = 20261212;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const pick = <T>(items: T[]) => items[Math.floor(rand() * items.length)];
function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function dateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(date);
}
// Kalendertag in Europe/Istanbul als UTC-Mitternacht (wie today() in src/lib/stats.ts)
function dayOffset(days: number) {
  return new Date(`${dateKey(new Date(Date.now() - days * 86_400_000))}T00:00:00Z`);
}
function monthKey(offset = 0) {
  const [y, m] = dateKey(new Date()).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

type BookRow = { id: string; olid: string; title: string; authors: string[]; pageCount: number | null };

// Für Vergleiche: Kleinbuchstaben ohne Akzente (ü → u, ı → i …)
function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ı/g, "i")
    .toLowerCase();
}

type SearchDoc = {
  key?: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  number_of_pages_median?: number;
  first_publish_year?: number;
};

async function search(q: string): Promise<SearchDoc[]> {
  const params = new URLSearchParams({
    q,
    sort: "editions",
    fields: "key,title,author_name,cover_i,number_of_pages_median,first_publish_year",
    limit: "10",
  });
  const res = await fetch(`https://openlibrary.org/search.json?${params}`, {
    headers: { "User-Agent": "BookBoxD/0.1 (Demo-Seed)" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return [];
  return (await res.json()).docs ?? [];
}

// Sucht das Werk mit den meisten Ausgaben, dessen Autor oder Titel passt – vermeidet Sammelbände und Studienhilfen
async function fetchBook(title: string, author: string, query?: string) {
  const surname = fold(author.split(" ").at(-1) ?? author);
  const wanted = fold(title);
  if (query && /^OL\d+W$/.test(query)) {
    const [doc] = await search(`key:/works/${query}`);
    return doc?.key ? toBook(doc, title, author) : null;
  }
  const q = query ?? `${title} ${author}`;
  let docs = await search(q);
  if (docs.length === 0) docs = await search(fold(q));
  // Sammelbände („A / B“) ausschließen; Reihenfolge: Titel und Autor passen > nur Titel > nur Autor
  const candidates = docs.filter((d) => !(d.title ?? "").includes("/"));
  const titleOk = (d: SearchDoc) => fold(d.title ?? "").includes(wanted);
  const authorOk = (d: SearchDoc) => d.author_name?.some((name) => fold(name).includes(surname)) ?? false;
  const doc =
    candidates.find((d) => titleOk(d) && authorOk(d)) ?? candidates.find(titleOk) ?? candidates.find(authorOk);
  if (!doc?.key) return null;
  return toBook(doc, title, author);
}

function toBook(doc: SearchDoc, title: string, author: string) {
  return {
    olid: doc.key!.replace("/works/", ""),
    // Anzeige mit unseren Titeln und lateinischen Autorennamen; Details lädt die Buchseite ohnehin von Open Library
    title,
    authors: [author],
    coverId: typeof doc.cover_i === "number" && doc.cover_i > 0 ? doc.cover_i : null,
    pageCount: typeof doc.number_of_pages_median === "number" ? doc.number_of_pages_median : null,
    publishedYear: typeof doc.first_publish_year === "number" ? doc.first_publish_year : null,
  };
}

async function loadBooks(): Promise<BookRow[]> {
  const rows: BookRow[] = [];
  for (const [title, author, query] of BOOKS) {
    const data = await fetchBook(title, author, query).catch(() => null);
    if (!data) {
      console.warn(`  ⚠ nicht gefunden: ${title} (${author})`);
      continue;
    }
    const book = await prisma.book.upsert({
      where: { olid: data.olid },
      create: data,
      update: { title: data.title, authors: data.authors, coverId: data.coverId ?? undefined, pageCount: data.pageCount ?? undefined },
      select: { id: true, olid: true, title: true, authors: true, pageCount: true },
    });
    rows.push(book);
    console.log(`  ${title} → ${data.olid}${data.coverId ? "" : " (ohne Cover)"}`);
  }
  console.log(`  ${rows.length} Bücher bereit`);
  return rows;
}

const matchesFavorite = (book: BookRow, favorites: string[]) =>
  favorites.some((fav) => book.authors.some((a) => a.toLowerCase().includes(fav.toLowerCase())));

// ───────────── Seed ─────────────
async function reset() {
  const { count } = await prisma.user.deleteMany({
    where: { email: { endsWith: DEMO_DOMAIN }, username: { in: USERS.map((u) => u.username) } },
  });
  console.log(`  ${count} Demo-Nutzer entfernt (inkl. ihrer Regale, Rezensionen, Follows und Stimmen)`);
}

async function main() {
  console.log("BookBoxD Demo-Seed");
  await reset();
  if (process.argv.includes("--reset")) return;

  console.log("Bücher von Open Library laden …");
  const books = await loadBooks();
  if (books.length < 10) throw new Error("Zu wenige Bücher gefunden – Open Library erreichbar?");

  // Ein paar „Lieblinge der Community“, damit die Top 10 eine klare Rangfolge hat
  const popular = shuffle(books).slice(0, 12);
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const year = Number(dateKey(new Date()).slice(0, 4));
  const users: { id: string; username: string }[] = [];

  for (const [index, profile] of USERS.entries()) {
    const user = await prisma.user.create({
      data: {
        email: `${profile.username.replace(/[^a-z0-9]/g, "")}${DEMO_DOMAIN}`,
        username: profile.username,
        passwordHash,
        bio: profile.bio,
        createdAt: dayOffset(330 - index * 17),
      },
      select: { id: true, username: true },
    });
    users.push(user);

    // Regal: Lieblingsautoren bevorzugt, dazu populäre und zufällige Bücher
    const favorites = books.filter((b) => matchesFavorite(b, profile.favorites));
    const shelf = [
      ...new Map(
        [...shuffle(favorites), ...shuffle(popular).slice(0, 5 + (index % 4)), ...shuffle(books).slice(0, 6)].map((b) => [b.id, b]),
      ).values(),
    ].slice(0, 9 + (index % 8));

    const streakDays = [0, 12, 3, 27, 0, 6, 1, 9, 45, 0, 4, 2][index];
    let readingCount = 0;

    for (const [i, book] of shelf.entries()) {
      const pages = book.pageCount ?? 280;
      const status: ReadingStatus = i < Math.ceil(shelf.length * 0.6) ? "READ" : readingCount < 2 ? "READING" : "WANT_TO_READ";
      if (status === "READING") readingCount++;

      const finishedAt = status === "READ" ? dayOffset(3 + Math.floor(rand() * 320)) : null;
      const rating = status === "READ" && rand() < 0.85 ? (matchesFavorite(book, profile.favorites) ? pick([4, 5, 5]) : pick([2, 3, 4, 4, 5])) : null;
      const currentPage = status === "READ" ? pages : status === "READING" ? Math.max(10, Math.floor(pages * (0.15 + rand() * 0.7))) : 0;

      await prisma.libraryEntry.create({
        data: {
          userId: user.id,
          bookId: book.id,
          status,
          rating,
          currentPage,
          finishedAt,
          createdAt: finishedAt ? new Date(finishedAt.getTime() - 20 * 86_400_000) : dayOffset(Math.floor(rand() * 60)),
        },
      });

      // Rezension, falls vorhanden und Buch gelesen
      const reviewKey = Object.keys(REVIEWS).find((key) => book.title.toLowerCase().includes(key.toLowerCase()));
      if (status === "READ" && reviewKey && rand() < 0.75) {
        const texts = REVIEWS[reviewKey];
        await prisma.review
          .create({
            data: {
              userId: user.id,
              bookId: book.id,
              body: texts[(index + i) % texts.length],
              published: rand() < 0.92,
              createdAt: new Date((finishedAt ?? new Date()).getTime() + 86_400_000),
            },
          })
          .catch(() => undefined);
      }

      // Lese-Streak: tägliche Einträge für ein Buch, das gerade gelesen wird
      if (status === "READING" && readingCount === 1) {
        const days = streakDays > 0 ? streakDays : 2 + Math.floor(rand() * 3);
        const startGap = streakDays > 0 ? 0 : 3; // ohne Streak: Lesetage liegen etwas zurück
        for (let d = 0; d < days; d++) {
          await prisma.readingLog.create({
            data: { userId: user.id, bookId: book.id, date: dayOffset(startGap + d), pagesRead: 8 + Math.floor(rand() * 35) },
          });
        }
        // ältere, unterbrochene Serie für den „längsten Streak“
        for (let d = 0; d < 5 + (index % 10); d++) {
          await prisma.readingLog.create({
            data: { userId: user.id, bookId: book.id, date: dayOffset(startGap + days + 10 + d), pagesRead: 10 + Math.floor(rand() * 25) },
          });
        }
      }
    }

    if (profile.goal) {
      await prisma.readingChallenge.create({ data: { userId: user.id, year, goal: profile.goal } });
    }
  }
  console.log(`  ${users.length} Demo-Leser mit Regalen, Rezensionen, Streaks und Challenges`);

  // Follows: jeder folgt 3–6 anderen
  const testUser = await prisma.user.findUnique({ where: { username: TEST_USERNAME }, select: { id: true } });
  let follows = 0;
  for (const user of users) {
    const others = shuffle(users.filter((u) => u.id !== user.id)).slice(0, 3 + Math.floor(rand() * 4));
    const targets = others.map((o) => o.id);
    if (testUser && rand() < 0.5) targets.push(testUser.id);
    for (const followingId of targets) {
      await prisma.follow.create({ data: { followerId: user.id, followingId, createdAt: dayOffset(Math.floor(rand() * 90)) } });
      follows++;
    }
  }

  // Testnutzer: folgt einigen Demo-Lesern und bekommt ein kleines Regal (nur fehlende Einträge)
  if (testUser) {
    for (const followed of users.slice(0, 5)) {
      await prisma.follow.upsert({
        where: { followerId_followingId: { followerId: testUser.id, followingId: followed.id } },
        create: { followerId: testUser.id, followingId: followed.id },
        update: {},
      });
    }
    const starter: [number, ReadingStatus, number | null][] = [
      [0, "READ", 5],
      [1, "READ", 4],
      [2, "READ", 4],
      [3, "READING", null],
      [4, "WANT_TO_READ", null],
      [5, "WANT_TO_READ", null],
    ];
    for (const [i, status, rating] of starter) {
      const book = popular[i];
      const pages = book.pageCount ?? 280;
      await prisma.libraryEntry.upsert({
        where: { userId_bookId: { userId: testUser.id, bookId: book.id } },
        create: {
          userId: testUser.id,
          bookId: book.id,
          status,
          rating,
          currentPage: status === "READ" ? pages : status === "READING" ? Math.floor(pages / 3) : 0,
          finishedAt: status === "READ" ? dayOffset(10 + i * 9) : null,
        },
        update: {},
      });
    }
    console.log("  Testnutzer „test“ folgt 5 Demo-Lesern und hat ein Start-Regal");
  }
  console.log(`  ${follows} Follows zwischen Demo-Lesern`);

  // Buch des Monats: Stimmen für diesen und den letzten Monat
  const candidates = popular.slice(0, 5);
  for (const [i, user] of users.entries()) {
    await prisma.bookVote.create({
      data: { userId: user.id, bookId: candidates[Math.min(i % 7, 4) % candidates.length].id, month: monthKey(0) },
    });
    if (i < 9) {
      await prisma.bookVote.create({
        data: { userId: user.id, bookId: candidates[(i + 2) % 3].id, month: monthKey(-1), createdAt: dayOffset(20 + i) },
      });
    }
  }
  console.log(`  Stimmen für das Buch des Monats (${monthKey(0)}) und den Vormonat (${monthKey(-1)})`);
  console.log(`Fertig. Demo-Login: z. B. „lesefuchs“ / „${DEMO_PASSWORD}“`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
