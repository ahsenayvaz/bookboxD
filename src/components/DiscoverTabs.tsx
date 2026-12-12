"use client";

import { useSearchParams } from "next/navigation";
import { useId, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { DISCOVER_MODES, type DiscoverMode, MODE_PARAM, parseMode } from "@/lib/blind-date";

// Entdecken: Wischen (ID-24) und Blind Date (ID-28) als Tabs statt nebeneinander.
// Der gewählte Tab steht als ?modus=blind-date in der URL – verlinkbar und übersteht Neuladen.
// Beide Bereiche bleiben gerendert (nur verborgen), damit Stapel und Blind Date ihren Stand behalten.
export function DiscoverTabs({ swipe, blindDate }: { swipe: React.ReactNode; blindDate: React.ReactNode }) {
  const { t } = useI18n();
  const param = useSearchParams().get(MODE_PARAM);
  const [mode, setMode] = useState(() => parseMode(param));
  // Ändert sich die URL von außen (Link, Zurück), folgt der Tab ihr
  const [lastParam, setLastParam] = useState(param);
  if (param !== lastParam) {
    setLastParam(param);
    setMode(parseMode(param));
  }

  const id = useId();
  const tabRefs = useRef<Partial<Record<DiscoverMode, HTMLButtonElement | null>>>({});

  const tabs: { mode: DiscoverMode; label: string; icon: React.ReactNode; panel: React.ReactNode }[] = [
    { mode: "wischen", label: t.discover.tabSwipe, icon: <CardsIcon />, panel: swipe },
    { mode: "blind-date", label: t.discover.tabBlindDate, icon: <ParcelIcon />, panel: blindDate },
  ];

  function select(next: DiscoverMode, focus = false) {
    setMode(next);
    if (focus) tabRefs.current[next]?.focus();
    // Ohne Neuladen und ohne neuen Verlaufseintrag; Next.js gleicht useSearchParams an (Native History API)
    const params = new URLSearchParams(window.location.search);
    if (next === "wischen") params.delete(MODE_PARAM);
    else params.set(MODE_PARAM, next);
    const query = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }

  // Pfeiltasten wechseln den Tab (automatische Aktivierung), Pos1/Ende springen an den Rand
  function onKeyDown(e: React.KeyboardEvent) {
    const i = DISCOVER_MODES.indexOf(mode);
    const n = DISCOVER_MODES.length;
    const next =
      e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (next === -1) return;
    e.preventDefault();
    select(DISCOVER_MODES[next], true);
  }

  return (
    <div className="mt-8">
      <div
        role="tablist"
        aria-label={t.discover.modesLabel}
        onKeyDown={onKeyDown}
        className="mx-auto flex w-fit gap-1 rounded-full border border-line bg-walnut/80 p-1 shadow-[inset_0_1px_3px_rgb(0_0_0/0.25)] light:shadow-[inset_0_1px_2px_rgb(58_38_24/0.12)]"
      >
        {tabs.map((tab) => {
          const selected = tab.mode === mode;
          return (
            <button
              key={tab.mode}
              ref={(el) => {
                tabRefs.current[tab.mode] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${tab.mode}`}
              aria-selected={selected}
              aria-controls={`${id}-panel-${tab.mode}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(tab.mode)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-colors duration-300 ${
                selected
                  ? "bg-gradient-to-b from-terracotta to-terracotta-deep text-on-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_4px_12px_-4px_rgb(192_90_51/0.6)]"
                  : "text-sand hover:bg-ember/10 hover:text-cream"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => (
        <div
          key={tab.mode}
          role="tabpanel"
          id={`${id}-panel-${tab.mode}`}
          aria-labelledby={`${id}-tab-${tab.mode}`}
          hidden={tab.mode !== mode}
          tabIndex={0}
          className="mx-auto mt-8 w-full max-w-[720px] rounded-xl motion-safe:animate-fade-in"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}

function CardsIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
      <rect x="7" y="3.5" width="12" height="16" rx="2" transform="rotate(8 13 11.5)" />
      <rect x="4.5" y="4.5" width="12" height="16" rx="2" />
    </svg>
  );
}

function ParcelIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="7" width="16" height="13" rx="1.5" />
      <path d="M12 7v13M4 12h16M12 7c-1.5-3-5-3.5-5-1.2C7 7 12 7 12 7Zm0 0c1.5-3 5-3.5 5-1.2C17 7 12 7 12 7Z" />
    </svg>
  );
}
