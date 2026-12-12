import { useSyncExternalStore } from "react";
import type { ChatTurn } from "./assistant";

// ID-31: Zustand des KI-Assistenten im Browser. Schwebendes Fenster und /assistent teilen sich einen
// Store je Nutzer – eine laufende Anfrage landet auch dann im Verlauf, wenn die Komponente inzwischen
// nicht mehr angezeigt wird (z. B. nach einem Seitenwechsel). Verlauf und „offen/zu“ liegen zusätzlich
// im sessionStorage, damit ein Neuladen sie behält; der Server speichert weiterhin nichts.

export type AssistantChatState = {
  messages: ChatTurn[];
  open: boolean;
  pending: boolean;
  /** Eingabe, die noch nicht gesendet wurde (z. B. nach einem Fehler zurückgelegt) */
  draft: string;
  error?: string;
  /** Verbleibende Fragen laut letzter Antwort; fehlt, solange noch nicht gefragt wurde */
  remaining?: number;
  /** Antwort kam, während das Fenster geschlossen war */
  unread: boolean;
};

export type AssistantStore = {
  getSnapshot: () => AssistantChatState;
  subscribe: (listener: () => void) => () => void;
  set: (patch: Partial<AssistantChatState> | ((state: AssistantChatState) => Partial<AssistantChatState>)) => void;
};

export const STORAGE_PREFIX = "bbd_assistant:";
/** Mehr nimmt die Server Action ohnehin nicht an */
export const MAX_STORED_MESSAGES = 40;

const INITIAL_STATE: AssistantChatState = { messages: [], open: false, pending: false, draft: "", unread: false };

type Persisted = { open: boolean; messages: ChatTurn[] };

function isTurn(value: unknown): value is ChatTurn {
  if (!value || typeof value !== "object") return false;
  const turn = value as Record<string, unknown>;
  return (turn.role === "user" || turn.role === "assistant") && typeof turn.content === "string";
}

function storage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    // z. B. gesperrter Speicher im privaten Modus
    return undefined;
  }
}

export function loadPersisted(owner: string): AssistantChatState {
  const raw = storage()?.getItem(STORAGE_PREFIX + owner);
  if (!raw) return INITIAL_STATE;
  try {
    const data = JSON.parse(raw) as Partial<Persisted>;
    const messages = Array.isArray(data.messages) ? data.messages.filter(isTurn).slice(-MAX_STORED_MESSAGES) : [];
    // Wurde während einer laufenden Anfrage neu geladen, fehlt die Antwort: Frage zurück ins Eingabefeld
    const last = messages.at(-1);
    const draft = last?.role === "user" ? last.content : "";
    if (draft) messages.pop();
    return { ...INITIAL_STATE, open: data.open === true, messages, draft };
  } catch {
    return INITIAL_STATE;
  }
}

function persist(owner: string, state: AssistantChatState) {
  const store = storage();
  if (!store) return;
  const data: Persisted = { open: state.open, messages: state.messages.slice(-MAX_STORED_MESSAGES) };
  try {
    store.setItem(STORAGE_PREFIX + owner, JSON.stringify(data));
  } catch {
    // Speicher voll oder gesperrt – der Chat funktioniert trotzdem, nur ohne Wiederherstellung
  }
}

// Verläufe anderer Konten in diesem Tab entfernen (z. B. nach Ab- und Anmelden als jemand anderes)
function forgetOtherOwners(owner: string) {
  const store = storage();
  if (!store) return;
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (key?.startsWith(STORAGE_PREFIX) && key !== STORAGE_PREFIX + owner) store.removeItem(key);
  }
}

function createStore(owner: string): AssistantStore {
  let state: AssistantChatState | undefined;
  const listeners = new Set<() => void>();

  function current() {
    if (!state) {
      forgetOtherOwners(owner);
      state = loadPersisted(owner);
    }
    return state;
  }

  return {
    getSnapshot: current,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(patch) {
      const prev = current();
      const next = { ...prev, ...(typeof patch === "function" ? patch(prev) : patch) };
      state = next;
      if (next.open !== prev.open || next.messages !== prev.messages) persist(owner, next);
      listeners.forEach((listener) => listener());
    },
  };
}

const stores = new Map<string, AssistantStore>();

export function getAssistantStore(owner: string): AssistantStore {
  let store = stores.get(owner);
  if (!store) {
    store = createStore(owner);
    stores.set(owner, store);
  }
  return store;
}

/** Nur für Tests: alle Stores vergessen (der sessionStorage bleibt unberührt) */
export function resetAssistantStores() {
  stores.clear();
}

// Der Server kennt den sessionStorage nicht → hydriert wird mit dem leeren Zustand,
// danach rendert React sofort mit dem gespeicherten Verlauf nach.
const getServerSnapshot = () => INITIAL_STATE;

export function useAssistantStore(owner: string): [AssistantChatState, AssistantStore] {
  const store = getAssistantStore(owner);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot);
  return [state, store];
}
