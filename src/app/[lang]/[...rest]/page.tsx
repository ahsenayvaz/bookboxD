import { notFound } from "next/navigation";

// Unbekannte Pfade landen nach der Umschreibung im Proxy hier (z. B. /de/gibt-es-nicht) und zeigen
// die not-found-Seite der jeweiligen Sprache innerhalb des normalen Layouts.
export default function CatchAll() {
  notFound();
}
