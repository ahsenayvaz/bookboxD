# BookBoxD

Web-Anwendung zum Verwalten der eigenen Lektüre – im Stil von Letterboxd.
INF303 Software Engineering Projekt, Türkisch-Deutsche Universität (WiSe 2026).

**Stack:** Next.js 16 (App Router, Cache Components, DE/EN) · Tailwind CSS 4 · Prisma 7 · PostgreSQL (Supabase) · Open Library API · OpenRouter / Claude API

## Einrichtung

```bash
npm install                 # erzeugt auch den Prisma Client (postinstall)
cp .env.example .env        # Werte eintragen, siehe unten
npm run db:deploy           # Migrationen auf die Datenbank anwenden
npm run db:seed             # optional: Demo-Leser, Bücher & Aktivitäten anlegen
npm run dev                 # http://localhost:3000
```

### Umgebungsvariablen

| Variable             | Woher                                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | Supabase → _Connect_ → **Transaction pooler** (Port 6543) – wird von der App zur Laufzeit genutzt               |
| `DIRECT_URL`         | Supabase → _Connect_ → **Session pooler** (Port 5432) – wird von Prisma für Migrationen und Seed genutzt        |
| `SESSION_SECRET`     | Zufallswert ≥ 32 Zeichen: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`         |
| `OPENROUTER_API_KEY` | _Optional (ID-31):_ OpenRouter-Schlüssel für den KI-Assistenten (`OPENROUTER_MODEL` optional, sonst Gemini Flash) |
| `ANTHROPIC_API_KEY`  | _Optional (ID-31):_ Alternativ direkter Claude-API-Schlüssel (falls `OPENROUTER_API_KEY` leer ist)              |
| `SMTP_USER` / `SMTP_PASS` | _Optional:_ Gmail-Adresse + 16-stelliges App-Passwort für „Passwort vergessen“ (`SMTP_FROM` optional; ohne SMTP erscheint der Link lokal in der Server-Konsole) |
| `APP_URL`            | _Optional (in Produktion empfohlen):_ Öffentliche Basis-URL ohne `/` am Ende für Links in E-Mails               |

### Datenbank

- Schema: `prisma/schema.prisma`, Migrationen: `prisma/migrations/`
- Schema ändern → `npm run db:migrate -- --name <beschreibung>` (erstellt und wendet eine neue Migration an)
- Demo-Daten → `npm run db:seed` legt Bücher, Demo-Profile (`@example.com`, Passwort `demo1234`), Follows, Rezensionen und Abstimmungen an; `npm run db:seed -- --reset` entfernt nur die Demo-Nutzer wieder
- Daten ansehen → `npm run db:studio`
- Die Migrationen aktivieren **Row Level Security** auf allen Tabellen. Ohne RLS wären die Tabellen über die
  öffentliche Supabase-REST-API lesbar (inkl. Passwort-Hashes). Prisma verbindet sich als Owner und ist davon nicht
  betroffen. Neue Tabellen in späteren Migrationen ebenfalls mit `ALTER TABLE "…" ENABLE ROW LEVEL SECURITY;` sperren.

## Sprint 2 – Umsetzung

| Backlog | Inhalt                                    | Umsetzung                                                                                        |
| ------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ID-33   | Sichere Authentifizierung                 | bcrypt-Hashes (12 Runden), signiertes httpOnly-Session-Cookie (`src/lib/session.ts`, `dal.ts`)    |
| ID-18   | Passwortgeschützte Anmeldung              | `/register`, `/login` (E-Mail oder Benutzername), Abmelden; `src/actions/auth.ts`                |
| ID-34   | Datenschutzerklärung & KVKK               | `/datenschutz` (DSGVO, Deutsch), `/kvkk` (Aydınlatma Metni, Türkisch), Zustimmung bei Registrierung |
| ID-5    | Benutzerprofil erstellen und bearbeiten   | `/u/[username]` mit Statistik & Streak, `/settings` (Benutzername, Bio, Konto löschen)            |
| ID-6    | Profilbild hochladen                      | JPG/PNG, max. 2 MB, Formatprüfung am Inhalt, auf 400×400 verkleinert, Standardavatar             |
| ID-7    | Suche nach Buch oder Autor                | `/search` mit Filter Alles/Titel/Autor, Seitenumschaltung                                        |
| ID-19   | Bücher mit Covern anzeigen                | Cover in Suche, Listen und Detailseite (über `next/image`)                                       |
| ID-12   | Buchdetailseite                           | `/book/[id]`: Cover, Titel, Autor, Beschreibung, Seitenzahl, Ø-Bewertung, Rezensionen            |
| ID-32   | Datenbank-Architektur (Rest aus Sprint 1) | User, Avatar, Book, LibraryEntry, Review, ReadingLog                                             |

**Zusätzlich:** Auf der Detailseite kann ein Buch bereits den Listen _Gelesen / Lese ich / Will lesen_ zugeordnet
werden (Vorgriff auf ID-17), damit Profil-Statistik und Regale mit echten Daten funktionieren.

## Sprint 3 – Umsetzung

| Backlog | Inhalt                                  | Umsetzung                                                                                                   |
| ------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| ID-29   | Bibliothek bearbeiten                   | `/library`: alle Bücher, Filter nach Liste, Sortierung, Liste wechseln, entfernen (`LibraryControls`)        |
| ID-17   | Leselisten Gelesen / Lese ich / Will lesen | Zuordnen & Verschieben auf Detailseite und in `/library`; „Gelesen“ setzt `finishedAt` und 100 % Fortschritt |
| ID-13   | Lesefortschritt aktualisieren           | Detailseite (Status „Lese ich“): aktuelle Seite eintragen, Prüfung 0 … Seitenzahl; letzte Seite → „Gelesen“  |
| ID-14   | Sternebewertung                         | 1–5 Sterne nur für gelesene Bücher, erneuter Klick entfernt die Bewertung (`StarRating`)                     |
| ID-15   | Rezension schreiben, bearbeiten, löschen | „Deine Rezension“ auf der Detailseite; veröffentlichen oder als privaten Entwurf speichern (`actions/review.ts`) |
| ID-21   | Lese-Streak                             | Neue Seiten erzeugen einen `ReadingLog` pro Buch und Tag (Europe/Istanbul); aktueller + längster Streak, letzte 7 Tage |
| ID-22   | Reading Challenge                       | Jahresziel (1–500 Bücher) auf Profil und in `/library` setzen, ändern, entfernen (`ReadingChallenge`)        |
| ID-20   | Fortschrittsbalken für Challenges       | `ProgressBar` mit Markierung „nach Plan“; auch für Lesefortschritt im Regal und in der Bibliothek            |

**Migration:** `20261116000000_sprint3_progress_challenge` (Tabelle `ReadingChallenge`, Spalte `LibraryEntry.finishedAt`,
ein `ReadingLog` pro Nutzer/Buch/Tag). Vorher als gelesen markierte Bücher übernehmen `updatedAt` als `finishedAt`.
Anwenden mit `npm run db:deploy`.

## Sprint 4 – Umsetzung

| Backlog | Inhalt                                        | Umsetzung                                                                                                      |
| ------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| ID-16   | Nutzern folgen                                | Folgen/Entfolgen auf Profilen (`FollowButton`), Follower- & Gefolgt-Zähler sowie Aktivitäten-Feed unter `/leser` |
| ID-30   | Matching anhand gelesener Bücher              | Vorschläge ähnlicher Leser nach gemeinsamen Büchern auf Profilen und unter `/leser` (`SimilarReaders`, `lib/social.ts`) |
| ID-24   | Buchempfehlungen per Wischgeste               | `/entdecken` (Tab „Wischstapel“): Themenbasierte Buchkarten – rechts = „Will lesen“, links = überspringen (`SwipeDeck`) |
| ID-28   | Zwei verdeckte Bücher aufdecken (Blind Date)  | `/entdecken` (Tab „Blind Date“): Zwei verdeckte Bücher mit Teaser-Hinweisen, Antippen deckt das gewählte Buch auf (`BlindDate`) |
| ID-23   | Top 10 der meistgelesenen Bücher              | `/top` sowie Vorschau auf der Startseite mit den zehn meistgelesenen Büchern der Community (`lib/community.ts`) |
| ID-27   | Buch des Monats mit Community-Abstimmung      | `/buch-des-monats`: Monatliche Abstimmung (eine Stimme pro Nutzer & Monat, wechselbar) und Gewinner-Anzeige (`VoteButton`) |
| ID-31   | KI-Assistent                                  | `/assistent` sowie schwebendes Chat-Widget unten rechts (`FloatingAssistant`) mit persönlichem Bibliothekskontext und Tageskontingent |
| ID-26   | Helles & dunkles Design (Dark Mode)           | Umschalter im Header (`ThemeToggle`) und in `/settings` (`ThemeSelect`) zwischen dunkler und heller Leseecken-Optik ohne Aufblitzen |
| ID-25   | Benutzeroberfläche auf Deutsch und Englisch   | Zweisprachiges Routing unter `/de/…` und `/en/…`, Sprachwähler im Header & in `/settings`, lokalisierte Server-Action-Meldungen (`src/i18n/`) |

**Zusätzlich:** Passwort-Zurücksetzung per E-Mail-Link (`/passwort-vergessen`, `/passwort-zuruecksetzen` mit zeitlich begrenztem Einmal-Token) sowie idempotentes Demo-Seed-Skript (`npm run db:seed`).

**Migrationen:** `20261212000000_sprint4_social_community` (`Follow`, `BookVote`, `AssistantUsage`) und `20261212100000_password_reset` (`PasswordResetToken`), jeweils mit aktiviertem RLS. Anwenden mit `npm run db:deploy`.

### Hinweise

- **Buchdaten kommen von Open Library** statt Google Books: Die Google Books API beantwortet Anfragen ohne API-Key
  nicht mehr. Open Library ist kostenlos und braucht keinen Key (`src/lib/openlibrary.ts`).
- **Design:** warme Leseecken-Optik (dunkel & hell: „Leseecke am Morgen“) mit Animationen (Nachtzug-Illustration auf der Startseite, Buch öffnet sich beim Anmelden, Bücherregale). Bei „Bewegung reduzieren“ im Betriebssystem bleiben alle Animationen aus.
- **Schriften** (Fraunces, Figtree, Caveat) werden über Fontsource lokal ausgeliefert – keine Verbindung zu Google Fonts.
- **Vor dem Livegang** Kontaktadresse und Datenbank-Region in `src/lib/site.ts` anpassen (erscheinen in
  Datenschutzerklärung und KVKK-Seite).

## Projektstruktur

```
prisma/                 Schema, Migrationen + Demo-Seed (seed.ts)
src/actions/            Server Actions (auth, password-reset, profile, library, review, challenge, social, community, discover, assistant)
src/app/[lang]/         Zweisprachige Routen (App Router, de/en) + API-Routen unter src/app/api/
src/components/         UI-Komponenten (Regale, Wischstapel, Blind Date, KI-Widget, Theme- & Sprachwahl u. a.)
src/i18n/               Wörterbücher (de, en), Locale-Erkennung und Übersetzungs-Helfer
src/lib/                DB-Client, Session, DAL, Open Library, Statistik, Social, Community, Empfehlungen, KI & Mail
src/proxy.ts            Sprach-Routing und Weiterleitungen für geschützte Seiten
```
