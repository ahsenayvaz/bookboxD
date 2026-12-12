"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { askAssistant, type AssistantReply } from "@/actions/assistant";
import { formatNumber } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { de } from "@/i18n/de";
import type { ChatTurn } from "@/lib/assistant";
import { type AssistantStore, useAssistantStore } from "@/lib/assistant-chat-store";

// Der Server nutzt ohnehin nur die letzten Nachrichten – mehr muss nicht übertragen werden
const HISTORY_TO_SEND = 10;
/** Ab diesem Anteil des Limits wird der Zeichenzähler eingeblendet */
const COUNTER_FROM = 0.8;
/** So nah (px) am Ende gilt der Verlauf als „unten“ – nur dann scrollt er bei neuen Nachrichten mit */
export const STICK_THRESHOLD = 64;
/** Das Eingabefeld wächst bis zu so vielen Zeilen mit, danach scrollt es */
const MAX_INPUT_LINES = 5;

/** Beispielfragen (Deutsch); die angezeigte Sprache kommt aus dem Wörterbuch */
export const EXAMPLE_PROMPTS = de.assistant.examples;

export type AssistantChatProps = {
  /** Konto, zu dem der Verlauf im Browser gehört */
  owner: string;
  initialRemaining: number;
  dailyLimit: number;
  maxLength: number;
  /** "floating": Fenster unten rechts mit Titelleiste · "page": eingebettet auf /assistent */
  variant?: "floating" | "page";
  /** Ist der Chat gerade sichtbar? (schwebendes Fenster geöffnet) */
  active?: boolean;
  /** ID für die Überschrift im schwebenden Fenster (aria-labelledby des Dialogs) */
  titleId?: string;
  onClose?: () => void;
};

export function isNearBottom(el: Pick<HTMLElement, "scrollHeight" | "scrollTop" | "clientHeight">) {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= STICK_THRESHOLD;
}

// Fragt den Server und schreibt das Ergebnis in den Store – auch wenn die Komponente inzwischen
// nicht mehr angezeigt wird (Seitenwechsel, Fenster geschlossen).
async function ask(store: AssistantStore, previous: ChatTurn[], next: ChatTurn[], content: string, fallback: string) {
  let reply: AssistantReply;
  try {
    reply = await askAssistant(next.slice(-HISTORY_TO_SEND));
  } catch {
    reply = { error: fallback };
  }

  store.set((state) => {
    const remaining = reply.remaining ?? state.remaining;
    if (reply.answer) {
      return {
        pending: false,
        remaining,
        messages: [...next, { role: "assistant", content: reply.answer }],
        unread: state.unread || !state.open,
      };
    }
    // Frage zurück ins Eingabefeld, damit sie erneut gesendet werden kann
    // (außer es wurde inzwischen schon etwas Neues getippt)
    return {
      pending: false,
      remaining,
      messages: previous,
      draft: state.draft.trim() ? state.draft : content,
      error: reply.error ?? fallback,
    };
  });
}

// ID-31: Chat mit dem KI-Assistenten. Der Verlauf existiert nur in diesem Browser-Tab.
// Aufbau: feste Höhe, nur die Nachrichtenliste scrollt, das Eingabefeld bleibt unten.
export function AssistantChat({
  owner,
  initialRemaining,
  dailyLimit,
  maxLength,
  variant = "page",
  active = true,
  titleId,
  onClose,
}: AssistantChatProps) {
  const [chat, store] = useAssistantStore(owner);
  const { t, locale } = useI18n();
  const ids = useId();
  const inputId = `${ids}-question`;
  const hintId = `${ids}-hint`;
  const countId = `${ids}-count`;

  const logRef = useRef<HTMLDivElement>(null);
  const lastMessageRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const prevCountRef = useRef(chat.messages.length);

  // Folgt der Verlauf neuen Nachrichten? Nur solange man unten ist – wer hochscrollt, wird nicht weggerissen.
  const [stuck, setStuck] = useState(true);
  // Anzahl Nachrichten, die beim Hochscrollen schon da waren → alles danach ist „neu“
  const [seenCount, setSeenCount] = useState(0);
  // Beim Öffnen des Fensters wieder ans Ende springen (Zustand während des Renderns anpassen)
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (active) setStuck(true);
  }

  const { messages, pending, error, draft } = chat;
  const count = messages.length;
  const remaining = chat.remaining ?? initialRemaining;
  const exhausted = remaining <= 0;
  const trimmed = draft.trim();
  const showJump = !stuck && count > seenCount;
  const showCounter = draft.length >= maxLength * COUNTER_FROM;
  const isRefusal = error === t.assistant.errors.refusal;
  const floating = variant === "floating";

  // Die ganze Seite heißt jetzt „Assistent“ – das schwebende Fenster dort nicht zusätzlich offen halten
  useEffect(() => {
    if (!floating) store.set({ open: false, unread: false });
  }, [floating, store]);

  // Neue Nachrichten: mitscrollen, wenn man unten ist. Bei einer neuen Antwort deren Anfang zeigen,
  // damit lange Antworten nicht erst von unten nach oben gelesen werden müssen.
  useLayoutEffect(() => {
    const el = logRef.current;
    const previousCount = prevCountRef.current;
    prevCountRef.current = count;
    if (!el || !active || !stuck) return;

    const bottom = el.scrollHeight - el.clientHeight;
    let top = bottom;
    const last = lastMessageRef.current;
    if (count > previousCount && messages.at(-1)?.role === "assistant" && last) {
      top = Math.min(bottom, last.offsetTop - 12);
    }
    el.scrollTop = Math.max(0, top);
  }, [count, messages, pending, error, stuck, active]);

  // Eingabefeld wächst bis MAX_INPUT_LINES Zeilen mit, danach scrollt es selbst
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || !active) return;
    const style = window.getComputedStyle(el);
    const lineHeight = parseFloat(style.lineHeight) || 24;
    const chrome =
      (parseFloat(style.paddingTop) || 0) +
      (parseFloat(style.paddingBottom) || 0) +
      (parseFloat(style.borderTopWidth) || 0) +
      (parseFloat(style.borderBottomWidth) || 0);
    const max = lineHeight * MAX_INPUT_LINES + chrome;
    el.style.height = "auto";
    const needed = el.scrollHeight + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    el.style.height = `${Math.min(needed, max)}px`;
    el.style.overflowY = needed > max ? "auto" : "hidden";
  }, [draft, active]);

  function handleScroll() {
    const el = logRef.current;
    if (!el) return;
    const atBottom = isNearBottom(el);
    if (atBottom === stuck) return;
    setStuck(atBottom);
    if (!atBottom) setSeenCount(count);
  }

  function jumpToEnd() {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    setStuck(true);
    inputRef.current?.focus({ preventScroll: true });
  }

  function send(question: string) {
    const content = question.trim();
    if (!content || pending || exhausted) return;
    if (content.length > maxLength) {
      store.set({ error: t.assistant.tooLong(maxLength) });
      return;
    }

    const next: ChatTurn[] = [...messages, { role: "user", content }];
    store.set({ messages: next, draft: "", error: undefined, pending: true });
    // Wer selbst fragt, möchte die eigene Frage und gleich die Antwort sehen
    setStuck(true);
    void ask(store, messages, next, content, t.assistant.errors.generic);
  }

  function newChat() {
    store.set({ messages: [], error: undefined });
    setStuck(true);
    inputRef.current?.focus();
  }

  const remainingText = exhausted ? t.assistant.exhausted : t.assistant.remaining(remaining, dailyLimit);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {floating ? (
        <div className="flex shrink-0 items-center gap-3 border-b border-ink/10 py-3 pr-2.5 pl-4">
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-terracotta-deep text-on-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]"
          >
            <SparkIcon className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate font-serif text-base leading-tight font-semibold text-ink">
              {t.assistant.title}
            </h2>
            <p className="truncate text-xs text-ink-soft" aria-live="polite">
              {remainingText}
            </p>
          </div>
          {count > 0 && (
            <IconButton label={t.assistant.newChat} onClick={newChat} disabled={pending}>
              <NewChatIcon />
            </IconButton>
          )}
          <Link
            href="/assistent"
            aria-label={t.assistant.widget.openPage}
            title={t.assistant.widget.openPage}
            className={iconButton}
          >
            <ExpandIcon />
          </Link>
          <IconButton label={t.assistant.widget.close} onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </div>
      ) : (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-5 py-3">
          <p className="text-xs text-ink-soft" aria-live="polite">
            {remainingText}
          </p>
          {count > 0 && (
            <button type="button" disabled={pending} onClick={newChat} className="btn-ghost-ink px-3.5 py-1.5 text-xs">
              {t.assistant.newChat}
            </button>
          )}
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        {/* einziger scrollender Bereich; overscroll-contain verhindert, dass die Seite dahinter mitscrollt */}
        <div
          ref={logRef}
          role="log"
          aria-live="polite"
          aria-label={t.assistant.logLabel}
          tabIndex={0}
          onScroll={handleScroll}
          className="relative h-full space-y-3 overflow-y-auto overscroll-contain px-4 py-4 [scrollbar-gutter:stable] focus-visible:outline-offset-[-2px]! sm:px-5"
        >
          <div className="space-y-1.5 rounded-lg border border-honey/40 bg-honey/10 px-3 py-2 text-xs leading-relaxed text-ink-soft">
            <p>
              <strong className="text-ink">{t.assistant.noteLabel}</strong> {t.assistant.note}
            </p>
            <p>
              {t.assistant.privacyBefore}{" "}
              <Link
                href="/datenschutz#ki-assistent"
                className="font-medium text-terracotta-deep underline underline-offset-2 hover:decoration-2"
              >
                {t.assistant.privacyLink}
              </Link>
              {t.assistant.privacyAfter}
            </p>
          </div>

          {count === 0 && (
            <div className="space-y-3">
              <div className="flex justify-start">
                <p className={assistantBubble}>{t.assistant.widget.greeting}</p>
              </div>
              <p className="pt-1 text-xs font-medium text-ink-soft">{t.assistant.tryExample}</p>
              <ul className="flex flex-wrap gap-2">
                {t.assistant.examples.map((prompt) => (
                  <li key={prompt}>
                    <button
                      type="button"
                      disabled={pending || exhausted}
                      onClick={() => send(prompt)}
                      className="cursor-pointer rounded-full border border-ink/20 bg-parchment-deep/40 px-3 py-1.5 text-left text-[13px] text-ink transition-colors hover:border-terracotta hover:text-terracotta-deep disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {messages.map((message, index) => (
            <div
              key={index}
              ref={index === count - 1 ? lastMessageRef : undefined}
              className={`flex motion-safe:animate-fade-in ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {message.role === "user" ? (
                <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-terracotta-deep px-4 py-2.5 text-sm whitespace-pre-line text-on-accent [overflow-wrap:anywhere]">
                  <span className="sr-only">{t.assistant.you}</span>
                  {message.content}
                </p>
              ) : (
                <p className={assistantBubble}>
                  <span className="sr-only">{t.assistant.assistant}</span>
                  {message.content}
                </p>
              )}
            </div>
          ))}

          {pending && (
            <div role="status" className="flex justify-start">
              <span className="flex items-center gap-1 rounded-2xl rounded-bl-sm border border-ink/10 bg-parchment-deep/50 px-4 py-3.5">
                <span className="sr-only">{t.assistant.thinking}</span>
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    aria-hidden
                    className="h-1.5 w-1.5 rounded-full bg-ink-soft/70 motion-safe:animate-bounce"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </span>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className={
                isRefusal
                  ? "rounded-lg border border-honey/50 bg-honey/15 px-3.5 py-2.5 text-sm text-ink motion-safe:animate-fade-in"
                  : "rounded-lg border border-[#9a3b20]/25 bg-[#9a3b20]/8 px-3.5 py-2.5 text-sm text-[#8a321a] motion-safe:animate-fade-in"
              }
            >
              {error}
            </p>
          )}
        </div>

        {showJump && (
          <button
            type="button"
            onClick={jumpToEnd}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-parchment shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6)] transition-colors hover:bg-terracotta-deep hover:text-on-accent motion-safe:animate-fade-in"
          >
            {t.assistant.widget.newMessages}
            <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M6 2v8M2.5 6.5 6 10l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
        className={`shrink-0 border-t border-ink/10 px-3 pt-3 sm:px-4 ${
          floating ? "pb-[max(0.75rem,env(safe-area-inset-bottom))]" : "pb-3"
        }`}
      >
        <label htmlFor={inputId} className="sr-only">
          {t.assistant.questionLabel}
        </label>
        <div className="flex items-end gap-2 rounded-2xl border border-ink/20 bg-parchment-deep/30 py-1.5 pr-1.5 pl-3.5 transition-colors focus-within:border-terracotta focus-within:bg-parchment/60 focus-within:ring-2 focus-within:ring-terracotta/20">
          <textarea
            ref={inputRef}
            id={inputId}
            name="question"
            rows={1}
            maxLength={maxLength}
            value={draft}
            disabled={exhausted}
            onChange={(e) => store.set({ draft: e.target.value })}
            onKeyDown={(e) => {
              // Enter sendet, Umschalt+Enter fügt eine neue Zeile ein
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(draft);
              }
            }}
            aria-describedby={showCounter ? `${hintId} ${countId}` : hintId}
            placeholder={exhausted ? t.assistant.exhaustedPlaceholder : t.assistant.placeholder}
            className="min-h-9 flex-1 resize-none self-center bg-transparent py-1.5 text-[15px] leading-6 text-ink outline-none! placeholder:text-ink-soft/60 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={pending || exhausted || !trimmed}
            aria-busy={pending}
            aria-label={pending ? t.assistant.sending : t.assistant.ask}
            title={t.assistant.ask}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-terracotta-deep text-on-accent transition-[background-color,opacity,translate] hover:bg-terracotta motion-safe:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
          >
            {pending ? (
              <span
                aria-hidden
                className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
              />
            ) : (
              <SendIcon />
            )}
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-3 px-1 text-[11px] text-ink-soft">
          <p id={hintId} className="max-sm:sr-only">
            {t.assistant.widget.inputHint}
          </p>
          {showCounter && (
            <p
              id={countId}
              className={`ml-auto shrink-0 tabular-nums ${draft.length >= maxLength ? "font-semibold text-[#8a321a]" : ""}`}
            >
              <span aria-hidden>
                {formatNumber(draft.length, locale)} / {formatNumber(maxLength, locale)}
              </span>
              <span className="sr-only">{t.assistant.widget.charCount(draft.length, maxLength)}</span>
            </p>
          )}
        </div>
      </form>
    </div>
  );
}

const assistantBubble =
  "max-w-[90%] rounded-2xl rounded-bl-sm border border-ink/10 bg-parchment-deep/50 px-4 py-2.5 font-serif text-[15px] leading-relaxed whitespace-pre-line text-ink [overflow-wrap:anywhere]";

const iconButton =
  "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-parchment-deep hover:text-terracotta-deep disabled:cursor-not-allowed disabled:opacity-40";

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={iconButton}>
      {children}
    </button>
  );
}

function SvgIcon({ className = "h-[18px] w-[18px]", children }: { className?: string; children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function SparkIcon({ className }: { className?: string }) {
  return (
    <SvgIcon className={className}>
      <path d="M12 3.5c.4 3.9 2.6 6.1 6.5 6.5-3.9.4-6.1 2.6-6.5 6.5-.4-3.9-2.6-6.1-6.5-6.5 3.9-.4 6.1-2.6 6.5-6.5z" />
      <path d="M18.5 15.5c.2 1.5 1 2.3 2.5 2.5-1.5.2-2.3 1-2.5 2.5-.2-1.5-1-2.3-2.5-2.5 1.5-.2 2.3-1 2.5-2.5z" />
    </SvgIcon>
  );
}

export function CloseIcon({ className }: { className?: string }) {
  return (
    <SvgIcon className={className}>
      <path d="M6 6l12 12M18 6 6 18" />
    </SvgIcon>
  );
}

function NewChatIcon() {
  return (
    <SvgIcon>
      <path d="M12 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6" />
      <path d="M18 15v6M15 18h6" />
    </SvgIcon>
  );
}

function ExpandIcon() {
  return (
    <SvgIcon>
      <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </SvgIcon>
  );
}

function SendIcon() {
  return (
    <SvgIcon>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </SvgIcon>
  );
}
