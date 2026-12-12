import { describe, expect, it } from "vitest";
import { de } from "@/i18n/de";
import { en } from "@/i18n/en";
import { hashString, MODE_PARAM, pairFor, parseMode, pickVariant } from "@/lib/blind-date";
import {
  buildTeaser,
  cleanText,
  fitLength,
  genericTeaser,
  guessLanguage,
  isFiction,
  maskNames,
  normalizeShouting,
  pickCharacter,
  pickPlace,
  pickSentence,
  pickThemes,
  splitSentences,
  TEASER_MAX,
  TEASER_MIN,
  type TeaserFacts,
  themeSentence,
  timePhrase,
} from "@/lib/teaser";

function facts(extra: Partial<TeaserFacts> = {}): TeaserFacts {
  return {
    titles: [],
    authors: [],
    description: null,
    firstSentences: [],
    subjects: [],
    places: [],
    people: [],
    times: [],
    ...extra,
  };
}

// Angelehnt an echte Open-Library-Daten (gekürzt)
const CRIME = { olid: "OL166894W", title: "Crime and Punishment", authors: ["Fyodor Dostoevsky"] };
const CRIME_FACTS = facts({
  titles: ["Преступление и наказание"],
  authors: ["Фёдор Достоевский"],
  description:
    "From [wikipedia](https://en.wikipedia.org/wiki/Crime_and_Punishment):\r\n\r\nCrime and Punishment (Russian: Преступление и наказание, tr. Prestupleniye i nakazaniye; IPA: \\[prʲɪstʊˈplʲenʲɪjə\\]) is a novel by the Russian author Fyodor Dostoyevsky. It was first published in the literary journal The Russian Messenger in twelve monthly installments during 1866.[1](https://en.wikipedia.org/wiki/Crime_and_Punishment)\r\n\r\nCrime and Punishment focuses on the mental anguish and moral dilemmas of Rodion Raskolnikov, an impoverished ex-student in St. Petersburg who formulates and executes a plan to kill an unscrupulous pawnbroker for her cash. Raskolnikov argues that with the pawnbroker's money he can perform good deeds to counterbalance the crime, while ridding the world of a worthless vermin.\r\n\r\n---\r\n\r\nSee also:\r\n\r\n- [Other](https://openlibrary.org/works/OL7998899W)",
  firstSentences: [
    "Early one evening, during an exceptional heat wave in the beginning of July, a young man walked out into the street from the closetlike room he rented on Stoliarny Place.",
    "No início de julho, ao entardecer, sob um calor intenso, um jovem saiu do cubículo que sublocava na travessa S.",
    "В начале июля, в чрезвычайно жаркое время, под вечер, один молодой человек вышел из своей каморки.",
  ],
  subjects: ["Fiction", "Psychological fiction", "Murder", "Guilt", "Crime", "Murderers", "Remorse", "Translations into English"],
  places: ["Russia", "Saint Petersburg (Russia)"],
  people: ["Fyodor Dostoyevsky (1821-1881)", "Rodion Raskolnikov"],
  times: ["1533-1917", "19th century"],
});

describe("Teaser-Text säubern und zerlegen (ID-28)", () => {
  it("entfernt Markdown, Fußnoten, Lautschrift, Klammerzusätze, HTML, Anführungszeichen und Quellenlisten", () => {
    const paragraphs = cleanText(CRIME_FACTS.description!);
    expect(paragraphs[0]).toBe("From wikipedia:");
    expect(paragraphs[1]).toBe(
      "Crime and Punishment is a novel by the Russian author Fyodor Dostoyevsky. It was first published in the literary journal The Russian Messenger in twelve monthly installments during 1866.",
    );
    expect(paragraphs.join(" ")).not.toMatch(/See also|openlibrary|\[|\]|\(|\)/);

    expect(cleanText('<p>He said <b>“hello”</b> to **nobody** (really).</p>')).toEqual(["He said hello to nobody."]);
    expect(cleanText("A _quiet_ town.\n\n# Heading")).toEqual(["A quiet town.", "Heading"]);
  });

  it("zerlegt Absätze in Sätze, ohne an Abkürzungen oder Initialen zu trennen", () => {
    expect(splitSentences("Mr. Smith lives in St. Petersburg. He meets J. K. Someone! Does it end? Yes.")).toEqual([
      "Mr. Smith lives in St. Petersburg.",
      "He meets J. K. Someone!",
      "Does it end?",
      "Yes.",
    ]);
    expect(splitSentences("He came out of the garret in S. Place and walked towards K. bridge.")).toHaveLength(1);
  });

  it("erkennt Deutsch und Englisch, alles andere nicht", () => {
    expect(guessLanguage("When I wake up, the other side of the bed is cold.")).toBe("en");
    expect(guessLanguage("Als er erwachte, war die andere Seite des Bettes kalt und er war allein.")).toBe("de");
    expect(guessLanguage("El muchacho se llamaba Santiago.")).toBeNull();
    expect(guessLanguage("В начале июля, в чрезвычайно жаркое время.")).toBeNull();
    expect(guessLanguage("…")).toBeNull();
  });

  it("schreibt GROSSBUCHSTABEN aus Klappentexten normal, Abkürzungen bleiben", () => {
    expect(normalizeShouting("ON AN EXCEPTIONALLY hot evening a man left.")).toBe("On an exceptionally hot evening a man left.");
    expect(normalizeShouting("Addressed in GREEN INK with a PURPLE SEAL, the FBI letters arrive.")).toBe(
      "Addressed in green ink with a purple seal, the FBI letters arrive.",
    );
    expect(normalizeShouting("The CIA knows.")).toBe("The CIA knows.");
  });

  it("kürzt zu lange Sätze bevorzugt an einem Satzzeichen auf höchstens 180 Zeichen", () => {
    const short = "A short sentence.";
    expect(fitLength(short)).toEqual({ text: short, truncated: false });

    const long = `${"Somewhere in a cold northern city a young man waits for news from home, "}${"and the days grow shorter while the letters never come, ".repeat(3)}until spring.`;
    const { text, truncated } = fitLength(long);
    expect(truncated).toBe(true);
    expect(text.length).toBeLessThanOrEqual(TEASER_MAX);
    expect(text.length).toBeGreaterThanOrEqual(TEASER_MIN);
    expect(text.endsWith("…")).toBe(true);
    expect(text).not.toMatch(/[,\s]…$/);

    const noComma = `${"word ".repeat(60)}end.`;
    expect(fitLength(noComma).text.length).toBeLessThanOrEqual(TEASER_MAX);
  });
});

describe("Titel und Autor:in im Teaser maskieren (ID-28)", () => {
  it("macht aus dem Titel vor einem Klappentext-Verb „this book“ bzw. „dieses Buch“", () => {
    expect(maskNames("No matter your goals, Atomic Habits offers a proven framework.", ["Atomic Habits"], ["James Clear"], "en")).toEqual({
      text: "No matter your goals, this book offers a proven framework.",
      penalty: 1,
    });
    expect(maskNames("Crime and Punishment focuses on a young man.", ["Crime and Punishment"], [], "en").text).toBe(
      "This book focuses on a young man.",
    );
    expect(maskNames("Der Zauberberg erzählt von Hans.", ["Der Zauberberg"], [], "de").text).toBe("Dieses Buch erzählt von Hans.");
  });

  it("ersetzt Titel, Namensteile und Autor:in sonst durch eine Auslassung (mit hohem Abzug)", () => {
    const harry = maskNames(
      "Turning the envelope over, Harry saw a purple wax seal.",
      ["Harry Potter and the Philosopher's Stone"],
      ["J. K. Rowling"],
      "en",
    );
    expect(harry.text).toBe("Turning the envelope over, … saw a purple wax seal.");
    expect(harry.penalty).toBe(3);

    const author = maskNames("Rowling's debut: In The Hunger Games, Suzanne Collins drew on myths.", ["The Hunger Games"], ["Suzanne Collins", "J. K. Rowling"], "en");
    expect(author.text).toBe("The author’s debut: In …, … drew on myths.");
    expect(author.text).not.toMatch(/Hunger|Collins|Rowling/);

    // Kleingeschriebene Titelwörter sind gewöhnliche Wörter
    expect(maskNames("He commits the crime at night.", ["Crime and Punishment"], [], "en").text).toBe("He commits the crime at night.");
    // … aber die ganze Wortfolge ist der Titel, auch kleingeschrieben
    expect(maskNames("In the psychology of money, people differ.", ["The Psychology of Money"], [], "en").text).toBe("In …, people differ.");
  });

  it("erkennt übersetzte Titel am Satzanfang („The Alchemist details …“)", () => {
    expect(maskNames("The Alchemist details the journey of a shepherd.", ["O Alquimista"], ["Paulo Coelho"], "en").text).toBe(
      "This book details the journey of a shepherd.",
    );
  });
});

describe("Satz aus Beschreibung oder erstem Satz wählen (ID-28)", () => {
  it("wählt einen spannenden ersten Satz statt Klappentext-Floskeln und verrät nichts", () => {
    const teaser = pickSentence(CRIME_FACTS, CRIME, "de");
    expect(teaser).toEqual({
      text: "Early one evening, during an exceptional heat wave in the beginning of July, a young man walked out into the street from the closetlike room he rented on Stoliarny Place.",
      source: "opening",
      lang: "en",
    });
  });

  it("nimmt ohne ersten Satz einen Beschreibungssatz ohne Titel, Autor:in oder Verlagsangaben", () => {
    const teaser = pickSentence({ ...CRIME_FACTS, firstSentences: [] }, CRIME, "en");
    expect(teaser?.source).toBe("blurb");
    expect(teaser?.text).toMatch(/^Raskolnikov argues that with the pawnbroker's money/);
    expect(teaser?.text).not.toMatch(/Crime and Punishment|Dostoyevsky|novel|published/i);
    expect(teaser!.text.length).toBeLessThanOrEqual(TEASER_MAX);
  });

  it("bevorzugt einen ersten Satz in der Sprache der Oberfläche", () => {
    const f = facts({
      firstSentences: [
        "When I wake up, the other side of the bed is cold and nobody is there at all.",
        "Als ich aufwache, ist die andere Seite des Bettes kalt und niemand ist bei mir.",
      ],
    });
    const book = { olid: "OL1W", title: "Die Tribute von Panem", authors: [] };
    expect(pickSentence(f, book, "de")).toMatchObject({ lang: "de", text: expect.stringMatching(/^Als ich aufwache/) });
    expect(pickSentence(f, book, "en")).toMatchObject({ lang: "en", text: expect.stringMatching(/^When I wake up/) });
  });

  it("verwirft Floskeln, fremde Sprachen, Bruchstücke und zu kurze Sätze", () => {
    const book = { olid: "OL2W", title: "The Hunger Games", authors: ["Suzanne Collins"] };
    const f = facts({
      description:
        "The Hunger Games is a 2008 dystopian novel by the American writer Suzanne Collins. Winner of the Golden Prize and an international bestseller. It is short. See also:",
      firstSentences: ["El muchacho se llamaba Santiago.", "and then it ended without a capital letter."],
    });
    expect(pickSentence(f, book, "en")).toBeNull();
  });
});

describe("Themen-Satz und allgemeiner Hinweis (ID-28)", () => {
  it("baut aus Themen, Ort und Zeit einen lokalisierten Satz", () => {
    expect(themeSentence(CRIME_FACTS, CRIME, "de")).toBe("Eine Geschichte über Mord, Schuld und Reue, die im 19. Jahrhundert in Russland spielt.");
    expect(themeSentence(CRIME_FACTS, CRIME, "en")).toBe("A story of murder, guilt and remorse, set in Russia in the 19th century.");
  });

  it("lässt Themen weg, die im Titel stecken, und unterscheidet Sach- und Erzählbücher", () => {
    const book = { olid: "OL3W", title: "Atomic Habits", authors: ["James Clear"] };
    const f = facts({ subjects: ["Habit", "Habit breaking", "Behavior modification", "Self-actualization (psychology)", "Business"] });
    expect(pickThemes(f.subjects, [book.title], "de")).toEqual(["Verhaltensänderung", "Selbstverwirklichung", "Wirtschaft"]);
    expect(isFiction(f.subjects)).toBe(false);
    expect(themeSentence(f, book, "de")).toBe("Ein Buch über Verhaltensänderung, Selbstverwirklichung und Wirtschaft.");
    expect(themeSentence(f, book, "en")).toBe("A book about changing behaviour, self-fulfilment and business.");

    const story = facts({ subjects: ["Love -- Fiction", "Friendship in fiction"] });
    expect(themeSentence(story, { olid: "OL4W", title: "X", authors: [] }, "de")).toBe("Eine Geschichte über Liebe und Freundschaft.");
    expect(themeSentence(story, { olid: "OL4W", title: "X", authors: [] }, "en")).toBe("A story of love and friendship.");
  });

  it("übersetzt Orte und Zeitangaben und überspringt unbrauchbare Orte", () => {
    expect(pickPlace(["4 Privet Drive", "The Capitol", "Switzerland"], ["X"], "de")).toBe("in der Schweiz");
    expect(pickPlace(["Panem", "District 12"], ["The Hunger Games"], "en")).toBe("in Panem");
    expect(pickPlace(["Narnia"], ["The Chronicles of Narnia"], "de")).toBeNull();
    expect(pickPlace(["Saint Petersburg (Russia)"], ["X"], "de")).toBe("in Sankt Petersburg");

    expect(timePhrase("19th century", "de")).toBe("im 19. Jahrhundert");
    expect(timePhrase("21st century", "en")).toBe("in the 21st century");
    expect(timePhrase("Late 1990s", "de")).toBe("in den 1990er-Jahren");
    expect(timePhrase("1939-1945", "en")).toBe("during the Second World War");
    expect(timePhrase("1914-1918", "de")).toBe("im Ersten Weltkrieg");
    expect(timePhrase("1960-1975", "de")).toBe("zwischen 1960 und 1975");
    expect(timePhrase("1533-1917", "de")).toBeNull();
    expect(timePhrase("1984", "en")).toBe("in 1984");
    expect(timePhrase("Future", "de")).toBe("in der Zukunft");
    expect(timePhrase("Middle Ages", "en")).toBe("in the Middle Ages");
    expect(timePhrase("Bronze age", "en")).toBeNull();

    const onlySetting = facts({ places: ["Vienna"], times: ["Future"] });
    expect(themeSentence(onlySetting, { olid: "OL5W", title: "X", authors: [] }, "de")).toBe("Eine Geschichte, die in der Zukunft in Wien spielt.");
    expect(themeSentence(onlySetting, { olid: "OL5W", title: "X", authors: [] }, "en")).toBe("A story set in Vienna in the future.");
  });

  it("nennt als letzten Hinweis eine Figur – nie Autor:in, Verlag oder Titelfigur", () => {
    expect(pickCharacter(["Paulo Coelho", "HarperCollins", "Sea Lion Books", "Fyodor Dostoyevsky (1821-1881)", "Santiago"], ["O Alquimista"], ["Paulo Coelho"])).toBe("Santiago");
    expect(pickCharacter(["Harry Potter"], ["Harry Potter and the Philosopher's Stone"], [])).toBeNull();
    const f = facts({ people: ["Rodion Raskolnikov"] });
    expect(themeSentence(f, CRIME, "de")).toBe("Eine Geschichte rund um Rodion Raskolnikov.");
    expect(themeSentence(f, CRIME, "en")).toBe("A story revolving around Rodion Raskolnikov.");
    expect(themeSentence(facts({ subjects: ["Accessible book"] }), CRIME, "de")).toBeNull();
  });

  it("fällt der Reihe nach zurück: Satz → Themen-Satz → allgemeiner Hinweis", () => {
    expect(buildTeaser(CRIME, CRIME_FACTS, "de").source).toBe("opening");
    expect(buildTeaser(CRIME, { ...CRIME_FACTS, firstSentences: [], description: null }, "de")).toEqual({
      text: "Eine Geschichte über Mord, Schuld und Reue, die im 19. Jahrhundert in Russland spielt.",
      source: "themes",
      lang: "de",
    });

    const generic = buildTeaser(CRIME, null, "de");
    expect(generic).toEqual({ text: expect.any(String), source: "generic", lang: "de" });
    expect(de.blindDate.teaserGeneric).toContain(generic.text);
    // Stabil pro Buch, lokalisiert
    expect(buildTeaser(CRIME, facts(), "de")).toEqual(generic);
    expect(en.blindDate.teaserGeneric).toContain(genericTeaser(CRIME.olid, "en").text);
    expect(en.blindDate.teaserGeneric.indexOf(genericTeaser(CRIME.olid, "en").text)).toBe(
      de.blindDate.teaserGeneric.indexOf(generic.text),
    );
  });

  it("hält Länge und Verschwiegenheit für alle Quellen ein", () => {
    for (const locale of ["de", "en"] as const) {
      for (const f of [CRIME_FACTS, { ...CRIME_FACTS, firstSentences: [] }, { ...CRIME_FACTS, firstSentences: [], description: null }]) {
        const { text } = buildTeaser(CRIME, f, locale);
        expect(text.length).toBeLessThanOrEqual(TEASER_MAX);
        expect(text).not.toMatch(/Crime and Punishment|Dostoevsky|Dostoyevsky|Преступление/i);
      }
    }
  });
});

describe("Blind-Date-Hilfen (ID-28)", () => {
  it("bildet Paare reihum und beginnt nach dem letzten Paar von vorn", () => {
    expect(pairFor([1, 2, 3, 4], 0)).toEqual([1, 2]);
    expect(pairFor([1, 2, 3, 4], 1)).toEqual([3, 4]);
    expect(pairFor([1, 2, 3, 4], 2)).toEqual([1, 2]);
    expect(pairFor([1, 2, 3], 1)).toEqual([3, 1]);
    expect(pairFor([1], 0)).toEqual([]);
  });

  it("liest den Modus aus der URL und fällt sonst auf „Wischen“ zurück", () => {
    expect(MODE_PARAM).toBe("modus");
    expect(parseMode("blind-date")).toBe("blind-date");
    expect(parseMode("wischen")).toBe("wischen");
    expect(parseMode("<script>")).toBe("wischen");
    expect(parseMode(null)).toBe("wischen");
  });

  it("wählt stabil eine Variante pro Schlüssel", () => {
    expect(hashString("OL1W")).toBe(hashString("OL1W"));
    expect(hashString("")).toBe(0);
    expect(pickVariant(["a", "b", "c"], "OL1W")).toBe(pickVariant(["a", "b", "c"], "OL1W"));
  });
});
