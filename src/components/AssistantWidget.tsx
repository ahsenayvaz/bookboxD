"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { useI18n } from "@/i18n/client";
import { useAssistantStore } from "@/lib/assistant-chat-store";
import { AssistantChat, CloseIcon, SparkIcon } from "./AssistantChat";

// Auf diesen Seiten erscheint kein schwebender Assistent: /assistent zeigt den Chat schon als ganze Seite,
// die Anmelde- und Passwortseiten brauchen keine Ablenkung.
const HIDDEN_ON = ["/assistent", "/login", "/register", "/passwort-vergessen", "/passwort-zuruecksetzen"];

export function isWidgetHiddenOn(pathname: string | null) {
  // Je nach Render-Phase kommt der Pfad mit internem Sprachpräfix (/de/…) oder ohne
  const path = (pathname ?? "/").replace(/^\/(de|en)(?=\/|$)/, "") || "/";
  return HIDDEN_ON.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

type Props = {
  owner: string;
  initialRemaining: number;
  dailyLimit: number;
  maxLength: number;
};

// ID-31: KI-Assistent als schwebendes Fenster unten rechts. Lebt im Layout und bleibt deshalb beim
// Seitenwechsel bestehen; Verlauf und „offen/zu“ überstehen über den sessionStorage auch ein Neuladen.
// Nicht-modal: Die Seite dahinter bleibt bedienbar, Esc schließt, der Fokus springt beim Öffnen hinein
// und beim Schließen zurück auf den Knopf.
export function AssistantWidget({ owner, initialRemaining, dailyLimit, maxLength }: Props) {
  const pathname = usePathname();
  const [chat, store] = useAssistantStore(owner);
  const { t } = useI18n();
  const panelId = useId();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  // Fokus nur nach einer Aktion verschieben – nicht, wenn das Fenster nach dem Neuladen wieder aufgeht
  const focusRef = useRef<"panel" | "launcher" | null>(null);

  const hidden = isWidgetHiddenOn(pathname);
  const open = chat.open && !hidden;

  useEffect(() => {
    const target = focusRef.current;
    if (!target) return;
    focusRef.current = null;
    if (open && target === "panel") {
      const panel = panelRef.current;
      const field = panel?.querySelector<HTMLTextAreaElement>("textarea:not(:disabled)");
      (field ?? panel)?.focus({ preventScroll: true });
    } else if (!open && target === "launcher") {
      launcherRef.current?.focus();
    }
  }, [open]);

  if (hidden) return null;

  const launcherLabel = open
    ? t.assistant.widget.close
    : chat.unread
      ? `${t.assistant.widget.open} (${t.assistant.widget.unread})`
      : t.assistant.widget.open;

  function openPanel() {
    focusRef.current = "panel";
    store.set({ open: true, unread: false });
  }

  function closePanel() {
    focusRef.current = "launcher";
    store.set({ open: false });
  }

  return (
    <>
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        tabIndex={-1}
        hidden={!open}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !e.nativeEvent.isComposing) {
            e.stopPropagation();
            closePanel();
          }
        }}
        className={[
          "paper fixed z-[60] flex flex-col overflow-hidden outline-none!",
          // Handy: fast bildschirmfüllendes Blatt von unten · ab sm: Fenster über dem Knopf
          "max-sm:inset-x-0 max-sm:top-[max(0.75rem,env(safe-area-inset-top))] max-sm:bottom-0 max-sm:rounded-t-2xl max-sm:rounded-b-none",
          "sm:right-5 sm:bottom-24 sm:h-[600px] sm:max-h-[calc(100dvh-7rem)] sm:w-[400px] sm:rounded-2xl",
          // Ein-/Ausblenden: @starting-style für das Öffnen, transition-discrete hält display beim Schließen
          "origin-bottom-right transition-[opacity,translate,scale,display] transition-discrete duration-200 ease-out motion-reduce:transition-none",
          open
            ? "translate-y-0 scale-100 opacity-100 starting:translate-y-4 starting:scale-95 starting:opacity-0"
            : "translate-y-4 scale-95 opacity-0",
        ].join(" ")}
      >
        <AssistantChat
          owner={owner}
          variant="floating"
          active={open}
          titleId={titleId}
          initialRemaining={initialRemaining}
          dailyLimit={dailyLimit}
          maxLength={maxLength}
          onClose={closePanel}
        />
      </div>

      <button
        ref={launcherRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={launcherLabel}
        title={launcherLabel}
        onClick={open ? closePanel : openPanel}
        className={[
          "fixed right-[max(1.25rem,env(safe-area-inset-right))] bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-[60]",
          "flex h-14 w-14 cursor-pointer items-center justify-center rounded-full focus-visible:rounded-full!",
          "bg-gradient-to-b from-terracotta to-terracotta-deep text-on-accent",
          "shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_10px_24px_-8px_rgb(0_0_0/0.6),0_0_0_1px_rgb(0_0_0/0.08)]",
          "transition-[translate,box-shadow] duration-300 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_14px_30px_-8px_rgb(240_160_75/0.55)] motion-safe:hover:-translate-y-0.5",
          "motion-safe:animate-pop",
          // Auf dem Handy verdeckt das Blatt den Knopf ohnehin – dort schließt das X in der Titelleiste
          open ? "max-sm:hidden" : "",
        ].join(" ")}
      >
        <span className="relative h-6 w-6">
          <SparkIcon
            className={`absolute inset-0 h-6 w-6 transition-[opacity,rotate,scale] duration-200 motion-reduce:transition-none ${
              open ? "scale-50 rotate-45 opacity-0" : "opacity-100"
            }`}
          />
          <CloseIcon
            className={`absolute inset-0 h-6 w-6 transition-[opacity,rotate,scale] duration-200 motion-reduce:transition-none ${
              open ? "opacity-100" : "scale-50 -rotate-45 opacity-0"
            }`}
          />
        </span>
        {chat.unread && !open && (
          <span
            aria-hidden
            data-testid="assistant-unread"
            className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-ember ring-2 ring-cocoa motion-safe:animate-pop"
          />
        )}
      </button>
    </>
  );
}
