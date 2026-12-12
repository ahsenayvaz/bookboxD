"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { askAssistant } from "@/actions/assistant";
import { formatNumber } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { de } from "@/i18n/de";
import type { ChatTurn } from "@/lib/assistant";
import { FormAlert } from "./FormMessages";

// Der Server nutzt ohnehin nur die letzten Nachrichten – mehr muss nicht übertragen werden
const HISTORY_TO_SEND = 10;

/** Beispielfragen (Deutsch); die angezeigte Sprache kommt aus dem Wörterbuch */
export const EXAMPLE_PROMPTS = de.assistant.examples;

type Props = {
  initialRemaining: number;
  dailyLimit: number;
  maxLength: number;
};

// ID-31: Chat mit dem KI-Assistenten. Der Verlauf existiert nur in diesem Browser-Tab.
export function AssistantChat({ initialRemaining, dailyLimit, maxLength }: Props) {
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string>();
  const [remaining, setRemaining] = useState(initialRemaining);
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  const { t, locale } = useI18n();

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, [messages, pending]);

  const exhausted = remaining <= 0;
  const trimmed = input.trim();

  function send(question: string) {
    const content = question.trim();
    if (!content || pending || exhausted) return;
    if (content.length > maxLength) {
      setError(t.assistant.tooLong(maxLength));
      return;
    }

    const next: ChatTurn[] = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setError(undefined);

    startTransition(async () => {
      const reply = await askAssistant(next.slice(-HISTORY_TO_SEND));
      if (reply.remaining !== undefined) setRemaining(reply.remaining);
      if (reply.answer) {
        setMessages([...next, { role: "assistant", content: reply.answer }]);
      } else {
        // Frage zurück ins Eingabefeld, damit sie erneut gesendet werden kann
        setMessages(messages);
        setInput(content);
        setError(reply.error ?? t.assistant.errors.generic);
      }
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-soft" aria-live="polite">
          {exhausted ? t.assistant.exhausted : t.assistant.remaining(remaining, dailyLimit)}
        </p>
        {messages.length > 0 && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setMessages([]);
              setError(undefined);
            }}
            className="btn-ghost-ink px-3.5 py-1.5 text-xs"
          >
            {t.assistant.newChat}
          </button>
        )}
      </div>

      <p className="rounded-lg border border-honey/40 bg-honey/10 px-3.5 py-2.5 text-xs text-ink-soft">
        <strong className="text-ink">{t.assistant.noteLabel}</strong> {t.assistant.note}
      </p>

      <div role="log" aria-live="polite" aria-label={t.assistant.logLabel} className="space-y-3">
        {messages.length === 0 && (
          <div>
            <p className="mb-2 text-sm text-ink-soft">{t.assistant.tryExample}</p>
            <ul className="flex flex-wrap gap-2">
              {t.assistant.examples.map((prompt) => (
                <li key={prompt}>
                  <button
                    type="button"
                    disabled={pending || exhausted}
                    onClick={() => send(prompt)}
                    className="rounded-full border border-ink/20 bg-parchment-deep/40 px-3.5 py-1.5 text-left text-sm text-ink transition-colors hover:border-terracotta hover:text-terracotta-deep disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {messages.map((message, index) =>
          message.role === "user" ? (
            <div key={index} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-terracotta-deep px-4 py-2.5 text-sm whitespace-pre-line text-on-accent">
                <span className="sr-only">{t.assistant.you}</span>
                {message.content}
              </p>
            </div>
          ) : (
            <div key={index} className="flex justify-start">
              <p className="max-w-[90%] rounded-2xl rounded-bl-sm border border-ink/10 bg-parchment-deep/50 px-4 py-2.5 font-serif leading-relaxed whitespace-pre-line text-ink">
                <span className="sr-only">{t.assistant.assistant}</span>
                {message.content}
              </p>
            </div>
          ),
        )}

        {pending && (
          <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
            <span
              aria-hidden
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent"
            />
            {t.assistant.thinking}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <FormAlert error={error} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="space-y-2"
      >
        <label htmlFor="assistant-question" className="field-label">
          {t.assistant.questionLabel}
        </label>
        <textarea
          id="assistant-question"
          name="question"
          rows={3}
          maxLength={maxLength}
          value={input}
          disabled={exhausted}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            // Enter sendet, Umschalt+Enter fügt eine neue Zeile ein
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(input);
            }
          }}
          aria-describedby="assistant-question-count"
          placeholder={exhausted ? t.assistant.exhaustedPlaceholder : t.assistant.placeholder}
          className="field resize-y"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span id="assistant-question-count" className="text-xs text-ink-soft tabular-nums">
            {formatNumber(input.length, locale)} / {formatNumber(maxLength, locale)}
          </span>
          <button type="submit" disabled={pending || exhausted || !trimmed} aria-busy={pending} className="btn-primary">
            {pending ? t.assistant.sending : t.assistant.ask}
          </button>
        </div>
      </form>
    </div>
  );
}
