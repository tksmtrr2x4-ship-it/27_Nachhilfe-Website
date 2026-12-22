import { notFound } from "next/navigation";
import { kanalFuerToken } from "@/lib/uploads/kanaele";
import { istOffen, loeschenAb, zeitText } from "@/lib/uploads/regeln";
import HochladenSeite from "@/components/upload/HochladenSeite";

// Dateien abgeben ohne Anmeldung und ohne Schülerakte. Öffentlich, aber nicht
// erratbar: Der Zufallstoken in der Adresse ist der Schlüssel. Jill öffnet und
// schließt den Kanal in der Verwaltung (Schüler:innen → Uploads).
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Dateien abgeben",
  robots: { index: false, follow: false },
  // Der Token soll beim Klick auf einen Link nicht mitreisen.
  referrer: "no-referrer",
};

export default async function HochladenPage({ params }) {
  const { token } = await params;
  const kanal = await kanalFuerToken(token);
  if (!kanal) notFound();

  if (!istOffen(kanal)) {
    return (
      <section className="mx-auto w-full max-w-xl px-5 py-20">
        <h1 className="text-[24px] font-semibold text-[var(--tinte)] sm:text-[30px]">Dieser Upload-Link ist geschlossen</h1>
        <p className="mt-3 text-[14px] sm:text-[16px]">Bitte fragen Sie Jill Hils nach einem neuen Link, wenn Sie noch etwas abgeben möchten.</p>
      </section>
    );
  }

  // Bewusst nur das Nötigste an den Browser: keine Akte, keine Dateiliste.
  return (
    <HochladenSeite
      token={kanal.token}
      titel={kanal.titel}
      hinweis={kanal.hinweis}
      offenBis={zeitText(kanal.offenBis, { uhrzeit: true })}
      geloeschtAm={zeitText(new Date(loeschenAb(kanal)).toISOString())}
    />
  );
}
