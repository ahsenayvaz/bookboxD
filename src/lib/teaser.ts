// ID-28: Hinweise („Teaser“) für das Blind Date mit einem Buch.
// Reine Funktionen ohne Netzwerkzugriff – die Rohdaten (Beschreibung, erste Sätze, Themen, Orte, Zeiten)
// liefert openlibrary.ts (getTeaserFacts). Ein Teaser ist genau ein neugierig machender Satz,
// der weder Titel noch Autor:in verrät.
//
// Reihenfolge der Quellen:
//   a) ein Satz aus der Werkbeschreibung oder ein erster Satz des Buchs (Originalsprache, meist Englisch)
//   b) ein Satz aus Themen, Schauplatz, Zeit oder Figur – in der Sprache der Oberfläche
//   c) ein allgemeiner Hinweis aus dem Wörterbuch

import { dictionaries, type Locale } from "@/i18n";
import { pickVariant } from "./blind-date";

export type TeaserSource = "opening" | "blurb" | "themes" | "generic";

export type Teaser = {
  text: string;
  source: TeaserSource;
  /** Sprache des Textes – Beschreibungen sind oft englisch, auch wenn die Oberfläche deutsch ist */
  lang: Locale;
};

/** Rohdaten zu einem Werk aus Open Library (siehe getTeaserFacts) */
export type TeaserFacts = {
  /** Weitere Titel des Werks (Originaltitel, Ausgaben) – werden zusätzlich zum Anzeigetitel maskiert */
  titles: string[];
  authors: string[];
  description: string | null;
  firstSentences: string[];
  subjects: string[];
  places: string[];
  people: string[];
  times: string[];
};

export type TeaserBook = { olid: string; title: string; authors: string[] };

/** Gewünschte Länge eines Teasers in Zeichen */
export const TEASER_MIN = 60;
export const TEASER_MAX = 180;
/** Kürzere Sätze kommen nur in Frage, wenn nichts Besseres da ist (z. B. ein starker erster Satz) */
export const TEASER_HARD_MIN = 40;
/** Mindestpunktzahl, damit ein Satz aus Beschreibung/erstem Satz statt des Themen-Satzes gewählt wird */
const MIN_SCORE = 1;
/** So viele Themen nennt der Themen-Satz höchstens */
const MAX_THEMES = 3;

// ───────────── Text säubern ─────────────

/** Markdown, HTML, Fußnoten, Links, Klammerzusätze und Anführungszeichen entfernen; liefert Absätze */
export function cleanText(raw: string): string[] {
  const text = raw
    // Quellenangaben & Linklisten am Ende („----“) abschneiden
    .split(/\r?\n\s*-{3,}/)[0]
    .replace(/<[^>]+>/g, " ")
    // maskierte eckige Klammern (z. B. Lautschrift „\[prʲɪ…\]“ oder Fußnoten „\[2\]“)
    .replace(/\\\[[^\]]*?\\\]/g, "")
    // Fußnoten-Links „[1](https://…)“ und „([source][1])“
    .replace(/\(?\[(?:\d+|source)\]\s*(?:\([^)]*\)|\[\d+\])\)?/gi, "")
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*\[\d+\]:.*$/gm, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\\([\\[\]()*_#])/g, "$1")
    .replace(/\*\*|__|(?<![\p{L}\p{N}])[*_]+(?=\S)|(?<=\S)[*_]+(?![\p{L}\p{N}])/gu, "")
    .replace(/^\s*#+\s*/gm, "");

  return text
    .split(/\r?\n/)
    .map((line) => {
      let s = line;
      // Klammerzusätze (auch verschachtelt) entfernen – meist Übersetzungen, Jahreszahlen, Lautschrift
      for (let i = 0; i < 3; i++) s = s.replace(/\s*\([^()]*\)/g, "").replace(/\s*\[[^[\]]*\]/g, "");
      return s
        .replace(/["“”„«»‟]/g, "")
        .replace(/\s+([,.;:!?…])/g, "$1")
        .replace(/\s{2,}/g, " ")
        .trim();
    })
    .filter(Boolean);
}

// Abkürzungen und Initialen, nach denen kein Satz endet
const ABBREVIATION = /(?:\b(?:Mr|Mrs|Ms|Dr|St|Sr|Jr|Prof|Mt|Ft|vs|etc|bzw|ca|Nr|usw|Hr|Fr|z\.\s?B|d\.\s?h|u\.\s?a)|(?:^|\s)\p{Lu})\.$/u;

/** Einen Absatz in Sätze zerlegen (einfach, aber robust gegen „Mr.“, „St.“ und Initialen) */
export function splitSentences(paragraph: string): string[] {
  const parts = paragraph.split(/(?<=[.!?…])\s+/);
  const sentences: string[] = [];
  for (const part of parts) {
    const prev = sentences.at(-1);
    if (prev !== undefined && (ABBREVIATION.test(prev) || /^\p{Ll}/u.test(part))) {
      sentences[sentences.length - 1] = `${prev} ${part}`;
    } else {
      sentences.push(part);
    }
  }
  return sentences.map((s) => s.trim()).filter(Boolean);
}

// ───────────── Sprache erkennen ─────────────

const EN_WORDS = new Set(
  "the and of to a is was he she his her that it with for on as at by from i you my they their when what who this into".split(" "),
);
const DE_WORDS = new Set(
  "der die das und ist ein eine einen einem nicht mit sich er sie ich zu den dem des im auf von für es als wie auch sein seine ihre hatte wurde aus bei nach noch nur wenn über".split(
    " ",
  ),
);

/** Grobe Spracherkennung über häufige Funktionswörter – nur Deutsch und Englisch, sonst `null` */
export function guessLanguage(text: string): Locale | null {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.length === 0) return null;
  // Andere Schriften (Kyrillisch, Griechisch, …) ausschließen
  const latin = words.filter((w) => /^[a-zà-öø-ÿß]+$/.test(w)).length;
  if (latin / words.length < 0.8) return null;

  const en = words.filter((w) => EN_WORDS.has(w)).length;
  const de = words.filter((w) => DE_WORDS.has(w)).length;
  const min = Math.max(2, words.length * 0.12);
  if (en >= min && en > de * 1.5) return "en";
  if (de >= min && de > en * 1.5) return "de";
  return null;
}

// ───────────── Titel und Autor:in maskieren ─────────────

const STOPWORDS = new Set([
  ...EN_WORDS,
  ...DE_WORDS,
  "an",
  "in",
  "or",
  "not",
  "no",
  "le",
  "la",
  "les",
  "el",
  "los",
  "o",
  "os",
  "il",
  "de",
  "del",
  "da",
  "di",
  "du",
  "van",
  "von",
  "y",
  "e",
  "et",
]);

const TITLE_MARK = "\u0001T\u0001";
const AUTHOR_MARK = "\u0001A\u0001";
const AUTHOR_POSSESSIVE_MARK = "\u0001P\u0001";

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function words(s: string) {
  return s.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
}

const BOUNDARY_START = "(?<![\\p{L}\\p{N}])";
const BOUNDARY_END = "(?![\\p{L}\\p{N}])";

/** Wortfolgen aus Titeln: der ganze Haupttitel und jede Teilfolge ab zwei Wörtern, die mit „echten“ Wörtern beginnt und endet */
function titlePhrases(titles: string[]) {
  const phrases = new Set<string>();
  for (const title of titles) {
    const main = title.split(/\s*[:–—(]\s*|\s+-\s+/)[0];
    const w = words(main);
    // Der ganze Haupttitel samt Artikel („Der Zauberberg“, „The Hunger Games“)
    if (w.length >= 2) phrases.add(w.join(" "));
    for (let i = 0; i < w.length; i++) {
      for (let j = i + 1; j < w.length; j++) {
        const first = w[i].toLowerCase();
        const last = w[j].toLowerCase();
        if (STOPWORDS.has(first) || STOPWORDS.has(last)) continue;
        phrases.add(w.slice(i, j + 1).join(" "));
      }
    }
  }
  return [...phrases].sort((a, b) => b.length - a.length);
}

/** Einzelne markante Wörter (Namen) aus Titeln bzw. Namen – nur großgeschrieben im Text maskiert */
function significantWords(names: string[]) {
  const result = new Set<string>();
  for (const name of names) {
    for (const w of words(name.split(/\s*[:(]\s*/)[0])) {
      const base = w.replace(/['’]s$/i, "");
      if (base.length >= 3 && !STOPWORDS.has(base.toLowerCase()) && !/^\d+$/.test(base)) result.add(base);
    }
  }
  return [...result].sort((a, b) => b.length - a.length);
}

function phraseRegExp(phrase: string, flags: string) {
  const body = words(phrase).map(escapeRegExp).join("[\\s,'’:-]+");
  return new RegExp(`${BOUNDARY_START}${body}(?:['’]s)?${BOUNDARY_END}`, flags);
}

// Verben, nach denen ein maskierter Titel wie „dieses Buch“ gelesen werden kann („X offers …“)
const BOOK_VERBS =
  /^\s+(?:tells|follows|explores|offers|details|chronicles|focuses|centers|centres|traces|depicts|describes|reveals|examines|recounts|presents|shows|introduces|takes|brings|captures|celebrates|weaves|blends|erzählt|beschreibt|zeigt|folgt|schildert|bietet)\b/i;
const AUTHOR_VERBS =
  /^\s+(?:writes|reveals|shows|explains|argues|draws|tells|offers|presents|describes|explores|introduces|shares|takes)\b/i;

type Masked = { text: string; penalty: number };

/**
 * Titel- und Autorennamen ersetzen. Wo es sprachlich passt, wird daraus „this book“/„dieses Buch“
 * bzw. „the author“ (kleiner Abzug), sonst eine Auslassung „…“ (großer Abzug – solche Sätze werden selten gewählt).
 */
export function maskNames(sentence: string, titles: string[], authors: string[], lang: Locale): Masked {
  let s = sentence;

  for (const phrase of titlePhrases(titles)) s = s.replace(phraseRegExp(phrase, "giu"), TITLE_MARK);
  for (const author of authors) {
    s = s.replace(phraseRegExp(author, "gu"), (m) => (/['’]s$/.test(m) ? AUTHOR_POSSESSIVE_MARK : AUTHOR_MARK));
  }
  // Einzelne Namensteile nur, wenn sie großgeschrieben sind („Harry saw …“, „Collins drew …“) –
  // kleingeschrieben sind es gewöhnliche Wörter („the crime“, „a stone“)
  for (const word of significantWords(authors)) {
    if (!/^\p{Lu}/u.test(word)) continue;
    s = s.replace(phraseRegExp(word, "gu"), (m) => (/['’]s$/.test(m) ? AUTHOR_POSSESSIVE_MARK : AUTHOR_MARK));
  }
  for (const word of significantWords(titles)) {
    const re = new RegExp(`${BOUNDARY_START}${escapeRegExp(capitalize(word))}(?:['’]s)?${BOUNDARY_END}`, "gu");
    s = s.replace(re, TITLE_MARK);
  }
  // Übersetzte Titel, die Open Library nicht kennt („O Alquimista“ ↔ „The Alchemist details …“):
  // „The“ + großgeschriebene Wörter + typisches Klappentext-Verb am Satzanfang ist fast immer der Titel
  s = s.replace(new RegExp(`^The(?:\\s+\\p{Lu}[\\p{L}'’-]*){1,3}(?=${BOOK_VERBS.source.slice(1)})`, "u"), TITLE_MARK);

  let penalty = 0;
  let out = "";
  const re = /\u0001([TAP])\u0001/g;
  let last = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const before = s.slice(last, m.index);
    const after = s.slice(m.index + m[0].length);
    const atStart = (out + before).trim() === "";
    let replacement = "…";
    if (m[1] === "T" && BOOK_VERBS.test(after)) {
      replacement = lang === "de" ? "dieses Buch" : "this book";
      penalty += 1;
    } else if (lang === "en" && m[1] === "P") {
      replacement = "the author’s";
      penalty += 1;
    } else if (lang === "en" && m[1] === "A" && AUTHOR_VERBS.test(after)) {
      replacement = "the author";
      penalty += 1;
    } else {
      penalty += 3;
    }
    out += before + (atStart ? capitalize(replacement) : replacement);
    last = m.index + m[0].length;
  }
  out += s.slice(last);

  const text = out
    .replace(/…(?:\s*(?:and|und|&)?\s*…)+/g, "…")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  return { text, penalty };
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ───────────── Satz bewerten und kürzen ─────────────

// Verlags- und Klappentext-Floskeln verraten nichts über die Geschichte
const STRONG_META =
  /\b(?:published|publication|editions?|translated|translations?|translator|awards?|prize|winner|won|acclaim(?:ed)?|reviewers?|critics?|best-?sell\w*|copyright|isbn|wikipedia|reprint\w*|film|movie|adapted|adaptation|volumes?|chapters?|foreword|illustrated|serialized|installments?|veröffentlicht|erschienen|ausgabe|übersetz\w*|auflage|preis|verfilm\w*|bestseller\w*)\b/i;
const MILD_META = /\b(?:novels?|authors?|writer|wrote|written|books?|series|sequel|trilogy|roman|autor\w*|buch|bücher|reihe|fortsetzung)\b/i;
const PRONOUN_START = /^(?:it|this|these|that|its|here|es|dies|dieses|diese|hier)\b/i;
const ACRONYMS = new Set(["USA", "FBI", "CIA", "NASA", "KGB", "NYC", "DNA", "BBC", "CEO", "NSA", "MI6", "DDR", "BRD"]);

/** GROSSBUCHSTABEN-Wörter (Klappentext-Stil) in normale Schreibung bringen, wenn ein Satz mehrere davon hat */
export function normalizeShouting(sentence: string): string {
  const shouty = sentence.match(/\b\p{Lu}{3,}\b/gu)?.filter((w) => !ACRONYMS.has(w)) ?? [];
  let s = sentence;
  // Kapitälchen am Satzanfang („ON AN EXCEPTIONALLY hot evening“)
  s = s.replace(/^((?:\p{Lu}+['’]?\p{Lu}*\s+)+)(?=\p{Ll})/u, (m) => capitalize(m.toLowerCase()));
  if (shouty.length >= 2) {
    s = s.replace(/\b\p{Lu}{3,}\b/gu, (w) => (ACRONYMS.has(w) ? w : w.toLowerCase()));
    s = capitalize(s);
  }
  return s;
}

/** Satz auf höchstens TEASER_MAX Zeichen kürzen – bevorzugt an einem Satzzeichen, sonst an einer Wortgrenze */
export function fitLength(sentence: string, max = TEASER_MAX): { text: string; truncated: boolean } {
  if (sentence.length <= max) return { text: sentence, truncated: false };
  const head = sentence.slice(0, max - 1);
  const clause = Math.max(head.lastIndexOf("; "), head.lastIndexOf(" – "), head.lastIndexOf(" — "), head.lastIndexOf(", "));
  const cut = clause >= TEASER_MIN ? clause : head.lastIndexOf(" ");
  return { text: `${head.slice(0, cut).replace(/[\s,;:–—-]+$/, "")}…`, truncated: true };
}

type Candidate = { text: string; source: "opening" | "blurb"; lang: Locale; score: number };

function scoreSentence(
  raw: string,
  source: Candidate["source"],
  index: number,
  book: { titles: string[]; authors: string[] },
  locale: Locale,
): Candidate | null {
  const sentence = normalizeShouting(raw.replace(/^['’\s]+|['’\s]+$/g, "").trim());
  // Nur ganze Sätze: Großbuchstabe am Anfang, Satzzeichen am Ende (keine Überschriften wie „See also:“)
  if (!/^[\p{Lu}\p{N}]/u.test(sentence) || !/[.!?…]$/.test(sentence)) return null;
  const lang = guessLanguage(sentence);
  if (!lang) return null;

  const masked = maskNames(sentence, book.titles, book.authors, lang);
  if (masked.text.replace(/[…\s.,!?]/g, "").length < TEASER_HARD_MIN / 2) return null;
  const { text, truncated } = fitLength(masked.text);
  if (text.length < TEASER_HARD_MIN) return null;

  // Floskeln am ursprünglichen Satz prüfen – „this book“ aus der Maskierung zählt nicht als Floskel
  const checked = sentence.replace(/^\s+/, "");
  let score = text.length >= TEASER_MIN ? 3 : 1;
  if (truncated) score -= 1;
  if (STRONG_META.test(checked)) score -= 6;
  else if (MILD_META.test(masked.text.replace(/\b(?:this book|dieses Buch|the author’s|the author)\b/gi, ""))) score -= 2;
  if (PRONOUN_START.test(checked)) score -= 2;
  if (/[?!]$/.test(text)) score += 1;
  if (source === "opening") score += 2;
  if (lang === locale) score += 2;
  score -= masked.penalty;
  score -= index * 0.2;
  return { text, source, lang, score };
}

/** Bester Satz aus Werkbeschreibung und ersten Sätzen – oder `null`, wenn keiner gut genug ist */
export function pickSentence(facts: TeaserFacts, book: TeaserBook, locale: Locale): Teaser | null {
  const names = { titles: [book.title, ...facts.titles], authors: [...book.authors, ...facts.authors] };
  const candidates: Candidate[] = [];

  const seen = new Set<string>();
  facts.firstSentences.forEach((raw, i) => {
    const first = cleanText(raw).flatMap(splitSentences)[0];
    if (!first || seen.has(first.toLowerCase())) return;
    seen.add(first.toLowerCase());
    const c = scoreSentence(first, "opening", i * 0.5, names, locale);
    if (c) candidates.push(c);
  });

  if (facts.description) {
    cleanText(facts.description)
      .flatMap(splitSentences)
      .forEach((sentence, i) => {
        const c = scoreSentence(sentence, "blurb", i, names, locale);
        if (c) candidates.push(c);
      });
  }

  const best = candidates.sort((a, b) => b.score - a.score)[0];
  if (!best || best.score < MIN_SCORE) return null;
  return { text: best.text, source: best.source, lang: best.lang };
}

// ───────────── Themen-Satz (lokalisiert) ─────────────

type Word = Record<Locale, string>;
const w = (en: string, de: string): Word => ({ en, de });

// Häufige Open-Library-Themen → Wort für „Eine Geschichte über …“ / „A story of …“
const THEMES: Record<string, Word> = {
  love: w("love", "Liebe"),
  romance: w("love", "Liebe"),
  "love stories": w("love", "Liebe"),
  "first loves": w("first love", "die erste Liebe"),
  "man-woman relationships": w("relationships", "Beziehungen"),
  "interpersonal relations": w("relationships", "Beziehungen"),
  friendship: w("friendship", "Freundschaft"),
  family: w("family", "Familie"),
  "family life": w("family", "Familie"),
  "brothers and sisters": w("siblings", "Geschwister"),
  sisters: w("sisters", "Schwestern"),
  brothers: w("brothers", "Brüder"),
  "mothers and daughters": w("mothers and daughters", "Mütter und Töchter"),
  "fathers and sons": w("fathers and sons", "Väter und Söhne"),
  marriage: w("marriage", "Ehe"),
  death: w("death", "Tod"),
  grief: w("grief", "Trauer"),
  loss: w("loss", "Verlust"),
  murder: w("murder", "Mord"),
  murderer: w("murder", "Mord"),
  "serial murderer": w("a serial killer", "einen Serienmörder"),
  crime: w("crime", "Verbrechen"),
  criminal: w("crime", "Verbrechen"),
  guilt: w("guilt", "Schuld"),
  remorse: w("remorse", "Reue"),
  conscience: w("conscience", "Gewissen"),
  revenge: w("revenge", "Rache"),
  betrayal: w("betrayal", "Verrat"),
  justice: w("justice", "Gerechtigkeit"),
  war: w("war", "Krieg"),
  "effects of war": w("war", "Krieg"),
  soldier: w("soldiers", "Soldaten"),
  survival: w("survival", "Überleben"),
  poverty: w("poverty", "Armut"),
  "severe poverty": w("poverty", "Armut"),
  starvation: w("hunger", "Hunger"),
  oppression: w("oppression", "Unterdrückung"),
  power: w("power", "Macht"),
  politics: w("politics", "Politik"),
  revolution: w("revolution", "Revolution"),
  freedom: w("freedom", "Freiheit"),
  liberty: w("freedom", "Freiheit"),
  slavery: w("slavery", "Sklaverei"),
  racism: w("racism", "Rassismus"),
  "race relations": w("racism", "Rassismus"),
  identity: w("identity", "Identität"),
  "coming of age": w("growing up", "das Erwachsenwerden"),
  "self-realization": w("finding yourself", "Selbstfindung"),
  "self-actualization": w("self-fulfilment", "Selbstverwirklichung"),
  "personal growth": w("personal growth", "persönliches Wachstum"),
  habit: w("habits", "Gewohnheiten"),
  "behavior modification": w("changing behaviour", "Verhaltensänderung"),
  success: w("success", "Erfolg"),
  money: w("money", "Geld"),
  "finance, personal": w("money", "Geld"),
  wealth: w("wealth", "Reichtum"),
  happiness: w("happiness", "Glück"),
  ambition: w("ambition", "Ehrgeiz"),
  magic: w("magic", "Magie"),
  wizard: w("wizards", "Zauberer"),
  witch: w("witches", "Hexen"),
  dragon: w("dragons", "Drachen"),
  vampire: w("vampires", "Vampire"),
  ghost: w("ghosts", "Geister"),
  "time travel": w("time travel", "Zeitreisen"),
  "outer space": w("outer space", "den Weltraum"),
  "interplanetary voyages": w("journeys to distant planets", "Reisen zu fernen Planeten"),
  "life on other planets": w("life on other planets", "Leben auf anderen Planeten"),
  robot: w("robots", "Roboter"),
  "artificial intelligence": w("artificial intelligence", "künstliche Intelligenz"),
  dystopia: w("a dark future", "eine düstere Zukunft"),
  "dystopian fiction": w("a dark future", "eine düstere Zukunft"),
  adventure: w("adventure", "Abenteuer"),
  "adventure and adventurers": w("adventure", "Abenteuer"),
  "voyages and travels": w("travel", "Reisen"),
  "sea stories": w("the sea", "das Meer"),
  pirate: w("pirates", "Piraten"),
  detective: w("detectives", "Ermittler"),
  "private investigators": w("detectives", "Ermittler"),
  mystery: w("secrets", "Geheimnisse"),
  secrecy: w("secrets", "Geheimnisse"),
  "missing persons": w("a disappearance", "ein Verschwinden"),
  kidnapping: w("a kidnapping", "eine Entführung"),
  spy: w("spies", "Spione"),
  espionage: w("espionage", "Spionage"),
  "good and evil": w("good and evil", "Gut und Böse"),
  "fate and fatalism": w("fate", "Schicksal"),
  faith: w("faith", "Glauben"),
  nature: w("nature", "Natur"),
  animal: w("animals", "Tiere"),
  dog: w("dogs", "Hunde"),
  cat: w("cats", "Katzen"),
  horse: w("horses", "Pferde"),
  school: w("school", "Schule"),
  "boarding schools": w("boarding school", "Internate"),
  teenager: w("teenagers", "Jugendliche"),
  orphan: w("orphans", "Waisen"),
  "social classes": w("class", "Klassenunterschiede"),
  loneliness: w("loneliness", "Einsamkeit"),
  "mental illness": w("mental illness", "psychische Krankheit"),
  insanity: w("madness", "Wahnsinn"),
  obsession: w("obsession", "Besessenheit"),
  jealousy: w("jealousy", "Eifersucht"),
  music: w("music", "Musik"),
  art: w("art", "Kunst"),
  artist: w("artists", "Künstler"),
  "books and reading": w("books and reading", "Bücher und das Lesen"),
  memory: w("memory", "Erinnerung"),
  dream: w("dreams", "Träume"),
  hope: w("hope", "Hoffnung"),
  courage: w("courage", "Mut"),
  "self-sacrifice": w("sacrifice", "Opferbereitschaft"),
  contest: w("competition", "Wettkämpfe"),
  "holocaust, jewish": w("the Holocaust", "den Holocaust"),
  "kings and rulers": w("kings and rulers", "Könige und Herrscher"),
  princess: w("princesses", "Prinzessinnen"),
  "knights and knighthood": w("knights", "Ritter"),
  alchemy: w("alchemy", "Alchemie"),
  alchemist: w("alchemists", "Alchemisten"),
  shepherd: w("shepherds", "Hirten"),
  science: w("science", "Wissenschaft"),
  business: w("business", "Wirtschaft"),
  psychology: w("psychology", "Psychologie"),
  leadership: w("leadership", "Führung"),
  communication: w("communication", "Kommunikation"),
  philosophy: w("philosophy", "Philosophie"),
  "human behavior": w("human behaviour", "menschliches Verhalten"),
};

// Orte mit eigener Schreibweise bzw. Präposition; alle anderen werden als „in <Ort>“ übernommen
const PLACES: Record<string, Word> = {
  russia: w("in Russia", "in Russland"),
  "russian empire": w("in the Russian Empire", "im Russischen Reich"),
  "saint petersburg": w("in St. Petersburg", "in Sankt Petersburg"),
  "st. petersburg": w("in St. Petersburg", "in Sankt Petersburg"),
  moscow: w("in Moscow", "in Moskau"),
  germany: w("in Germany", "in Deutschland"),
  france: w("in France", "in Frankreich"),
  italy: w("in Italy", "in Italien"),
  spain: w("in Spain", "in Spanien"),
  andalusia: w("in Andalusia", "in Andalusien"),
  "great britain": w("in Great Britain", "in Großbritannien"),
  scotland: w("in Scotland", "in Schottland"),
  ireland: w("in Ireland", "in Irland"),
  "united states": w("in the United States", "in den USA"),
  "new york": w("in New York", "in New York"),
  "new york (n.y.)": w("in New York", "in New York"),
  rome: w("in Rome", "in Rom"),
  venice: w("in Venice", "in Venedig"),
  vienna: w("in Vienna", "in Wien"),
  prague: w("in Prague", "in Prag"),
  egypt: w("in Egypt", "in Ägypten"),
  africa: w("in Africa", "in Afrika"),
  mexico: w("in Mexico", "in Mexiko"),
  brazil: w("in Brazil", "in Brasilien"),
  greece: w("in Greece", "in Griechenland"),
  turkey: w("in Turkey", "in der Türkei"),
  switzerland: w("in Switzerland", "in der Schweiz"),
  netherlands: w("in the Netherlands", "in den Niederlanden"),
  poland: w("in Poland", "in Polen"),
  sweden: w("in Sweden", "in Schweden"),
  norway: w("in Norway", "in Norwegen"),
  denmark: w("in Denmark", "in Dänemark"),
  australia: w("in Australia", "in Australien"),
  canada: w("in Canada", "in Kanada"),
  california: w("in California", "in Kalifornien"),
  siberia: w("in Siberia", "in Sibirien"),
  india: w("in India", "in Indien"),
  "outer space": w("in outer space", "im Weltall"),
};

function normalizeSubject(s: string) {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/\b(?:juvenile|in fiction|in literature|fiction|literature)\b/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^[\s,-]+|[\s,-]+$/g, "");
}

function lookupTheme(part: string): Word | undefined {
  return THEMES[part] ?? THEMES[part.replace(/s$/, "")] ?? THEMES[part.replace(/es$/, "")];
}

/** Überschneidet sich ein Hinweis mit dem Titel? Dann würde er zu viel verraten. */
function overlapsTitle(text: string, titleWords: Set<string>) {
  return words(text).some((x) => {
    const lower = x.toLowerCase();
    return titleWords.has(lower) || titleWords.has(lower.replace(/s$/, "")) || titleWords.has(`${lower}s`);
  });
}

function titleWordSet(titles: string[]) {
  return new Set(
    titles.flatMap(words).map((x) => x.toLowerCase().replace(/['’]s$/, "")).filter((x) => x.length >= 3 && !STOPWORDS.has(x)),
  );
}

export function isFiction(subjects: string[]) {
  return subjects.some((s) => /\b(?:fiction|novels?|stories|roman)\b/i.test(s) && !/non-?fiction/i.test(s));
}

/** Bis zu drei übersetzbare Themen, ohne Dubletten und ohne Wörter aus dem Titel */
export function pickThemes(subjects: string[], titles: string[], locale: Locale, max = MAX_THEMES): string[] {
  const titleWords = titleWordSet(titles);
  const result: string[] = [];
  for (const subject of subjects) {
    for (const part of subject.split(/\s*(?:--|,)\s*/).map(normalizeSubject)) {
      const theme = part && lookupTheme(part);
      if (!theme || result.includes(theme[locale])) continue;
      if (overlapsTitle(theme.en, titleWords) || overlapsTitle(theme.de, titleWords) || overlapsTitle(part, titleWords)) continue;
      result.push(theme[locale]);
      if (result.length >= max) return result;
    }
  }
  return result;
}

/** Erster brauchbarer Schauplatz als Ortsangabe („in Russland“) – ohne Hausnummern, Artikel oder Titelwörter */
export function pickPlace(places: string[], titles: string[], locale: Locale): string | null {
  const titleWords = titleWordSet(titles);
  for (const raw of places) {
    const name = raw.replace(/\([^)]*\)/g, "").split(/\s*(?:--|,)\s*/)[0].trim();
    if (!name || name.length > 30 || /\d/.test(name) || /^the\s/i.test(name)) continue;
    if (overlapsTitle(name, titleWords)) continue;
    const known = PLACES[name.toLowerCase()];
    if (known) return known[locale];
    if (!/^\p{Lu}/u.test(name)) continue;
    return `in ${name}`;
  }
  return null;
}

const ORDINAL_EN = (n: number) => {
  const rem = n % 100;
  if (rem >= 11 && rem <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
};

/** Zeitangaben wie „19th century“, „1990s“, „1939-1945“ oder „Future“ in eine Wendung übersetzen */
export function timePhrase(raw: string, locale: Locale): string | null {
  const s = raw.trim().toLowerCase();
  const de = locale === "de";

  const century = s.match(/^(\d{1,2})(?:st|nd|rd|th) century$/);
  if (century) {
    const n = Number(century[1]);
    return de ? `im ${n}. Jahrhundert` : `in the ${ORDINAL_EN(n)} century`;
  }
  const decade = s.match(/^(?:early |late |mid-?)?(1[5-9]\d|20\d)0['’]?s$/);
  if (decade) return de ? `in den ${decade[1]}0er-Jahren` : `in the ${decade[1]}0s`;

  const range = s.match(/^(\d{4})\s*-\s*(\d{4})$/);
  if (range) {
    const [from, to] = [Number(range[1]), Number(range[2])];
    if (from === 1939 && to === 1945) return de ? "im Zweiten Weltkrieg" : "during the Second World War";
    if (from === 1914 && to === 1918) return de ? "im Ersten Weltkrieg" : "during the First World War";
    if (to > from && to - from <= 30) return de ? `zwischen ${from} und ${to}` : `between ${from} and ${to}`;
    return null;
  }
  if (/^\d{4}$/.test(s)) return de ? `im Jahr ${s}` : `in ${s}`;
  if (s === "future") return de ? "in der Zukunft" : "in the future";
  if (s === "middle ages") return de ? "im Mittelalter" : "in the Middle Ages";
  if (s === "victorian era" || s === "victorian period") return de ? "im viktorianischen Zeitalter" : "in the Victorian era";
  if (s === "renaissance") return de ? "in der Renaissance" : "in the Renaissance";
  return null;
}

const NOT_A_CHARACTER = /\b(?:books?|press|publish\w*|verlag|inc|ltd|editions?|collins|harper\w*|penguin|random house)\b|\d|[()]/i;

/** Figur als letzter Hinweis – nur echte Namen, nicht Autor:in, Verlag oder Titelwörter */
export function pickCharacter(people: string[], titles: string[], authors: string[]): string | null {
  const titleWords = titleWordSet(titles);
  const authorWords = new Set(authors.flatMap(words).map((x) => x.toLowerCase()));
  for (const raw of people) {
    const name = raw.trim();
    const parts = words(name);
    if (parts.length < 1 || parts.length > 3 || NOT_A_CHARACTER.test(name)) continue;
    if (!parts.every((p) => /^\p{Lu}/u.test(p))) continue;
    if (overlapsTitle(name, titleWords) || parts.some((p) => authorWords.has(p.toLowerCase()))) continue;
    return name;
  }
  return null;
}

/** Lokalisierter Satz aus Themen, Schauplatz, Zeit oder Figur – oder `null`, wenn die Daten nichts hergeben */
export function themeSentence(facts: TeaserFacts, book: TeaserBook, locale: Locale): string | null {
  const t = dictionaries[locale].blindDate;
  const titles = [book.title, ...facts.titles];
  const themes = pickThemes(facts.subjects, titles, locale);
  const place = pickPlace(facts.places, titles, locale);
  const time = facts.times.map((x) => timePhrase(x, locale)).find(Boolean) ?? null;

  if (themes.length > 0 || place || time) {
    return t.teaserAbout({ themes, place, time, fiction: isFiction(facts.subjects) || Boolean(place || time) });
  }
  const character = pickCharacter(facts.people, titles, [...book.authors, ...facts.authors]);
  return character ? t.teaserAround(character) : null;
}

// ───────────── Gesamtablauf ─────────────

export function genericTeaser(olid: string, locale: Locale): Teaser {
  return { text: pickVariant(dictionaries[locale].blindDate.teaserGeneric, olid), source: "generic", lang: locale };
}

/** Teaser für ein Buch: Satz aus Beschreibung/erstem Satz → Themen-Satz → allgemeiner Hinweis */
export function buildTeaser(book: TeaserBook, facts: TeaserFacts | null, locale: Locale): Teaser {
  if (facts) {
    const sentence = pickSentence(facts, book, locale);
    if (sentence) return sentence;
    const about = themeSentence(facts, book, locale);
    if (about) return { text: about, source: "themes", lang: locale };
  }
  return genericTeaser(book.olid, locale);
}
