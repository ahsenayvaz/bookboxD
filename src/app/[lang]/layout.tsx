import type { Metadata } from "next";
import { Suspense } from "react";
// Schriften werden lokal ausgeliefert (keine Verbindung zu Google Fonts)
import "@fontsource-variable/caveat";
import "@fontsource-variable/figtree";
import "@fontsource-variable/figtree/wght-italic.css";
import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/fraunces/full-italic.css";
import { FloatingAssistant } from "@/components/FloatingAssistant";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { I18nProvider } from "@/i18n/client";
import { LOCALES } from "@/i18n/locale";
import { getI18n } from "@/i18n/server";
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from "@/lib/theme";
import "../globals.css";

// ID-25: [lang] ist ein interner Root-Parameter. Der Proxy schreibt jede Anfrage je nach Sprach-Cookie
// auf /de/… oder /en/… um, die sichtbaren URLs bleiben gleich. Beide Sprachen werden vorgerendert.
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: { default: t.meta.titleDefault, template: "%s • BookBoxD" },
    description: t.meta.description,
  };
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const { locale } = await getI18n();

  return (
    // data-theme kommt serverseitig immer als Standard ("dark"), damit die statische Hülle für alle gleich
    // bleibt (kein cookies() unter Cache Components). Das Inline-Skript übernimmt vor dem ersten Paint die
    // gespeicherte Wahl aus dem Cookie; suppressHydrationWarning erlaubt diese Abweichung an <html>.
    // lang dagegen stimmt schon im HTML, weil jede Sprache ihre eigene vorgerenderte Hülle hat.
    <html lang={locale} data-theme={DEFAULT_THEME} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans text-[15px]">
        <I18nProvider locale={locale}>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          {/* Schwebender KI-Assistent: liest das Session-Cookie → erst zur Laufzeit gestreamt. Liegt im Layout,
              damit Verlauf und offenes Fenster beim Seitenwechsel erhalten bleiben. */}
          <Suspense fallback={null}>
            <FloatingAssistant />
          </Suspense>
        </I18nProvider>
      </body>
    </html>
  );
}
