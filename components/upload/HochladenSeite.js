"use client";

import { useRef, useState } from "react";
import { ANNEHMEN, ERLAUBT_TEXT, MAX_BYTES, TYPEN, endungVon, groesse } from "@/lib/uploads/regeln";
import { fotoKleiner } from "@/components/upload/fotoKleiner";

// Abgabeseite eines Upload-Kanals: auswählen, prüfen, hochladen. Gedacht fürs
// Handy (Heftseiten fotografieren), geht am Rechner auch per Ziehen.
//
// Zustand je Datei: bereit → laeuft → fertig | fehler. Hochgeladen wird
// nacheinander; was schiefgeht, bleibt mit Grund stehen und lässt sich
// einzeln noch einmal versuchen.

const KNOPF = "inline-flex min-h-11 items-center justify-center rounded-[5px] px-4 py-2 text-[14px] font-semibold transition disabled:opacity-50 sm:text-[15px]";
const KNOPF_VOLL = `${KNOPF} bg-[#1f4e6e] text-[#fbf6ee] hover:bg-[#163a53]`;
const KNOPF_RAND = `${KNOPF} border border-[var(--linie)] bg-[var(--karte)] text-[var(--tinte)] hover:bg-[var(--mulde)]`;

function senden(token, datei, von, beiFortschritt) {
  return new Promise((ok, fehler) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/upload/${token}/dateien`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("x-datei-name", encodeURIComponent(datei.name));
    if (von) xhr.setRequestHeader("x-von", encodeURIComponent(von));
    xhr.upload.onprogress = (e) => e.lengthComputable && beiFortschritt(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let daten = {};
      try {
        daten = JSON.parse(xhr.responseText);
      } catch {
        // Antwort von nginx, kein JSON
      }
      if (xhr.status === 200 && daten.datei) ok(daten.datei);
      else fehler(new Error(daten.error || (xhr.status === 413 ? "Die Datei ist zu groß (höchstens 50 MB)." : "Das hat nicht geklappt. Bitte noch einmal versuchen.")));
    };
    xhr.onerror = () => fehler(new Error("Keine Verbindung. Bitte noch einmal versuchen."));
    xhr.send(datei);
  });
}

function vorabFehler(datei) {
  if (datei.size > MAX_BYTES) return "Zu groß (höchstens 50 MB).";
  if (!datei.size) return "Die Datei ist leer.";
  if (!TYPEN[endungVon(datei.name)] && !/^image\/(jpeg|png|webp|gif|heic|heif)$|^application\/pdf$/.test(datei.type)) return "Dieses Format geht nicht.";
  return "";
}

export default function HochladenSeite({ token, titel, hinweis, offenBis, geloeschtAm }) {
  const [liste, setListe] = useState([]);
  const [von, setVon] = useState("");
  const [laeuft, setLaeuft] = useState(false);
  const [ziehen, setZiehen] = useState(false);
  const dateiWahl = useRef(null);
  const kamera = useRef(null);
  const nummer = useRef(0);

  const aendern = (key, patch) => setListe((l) => l.map((e) => (e.key === key ? { ...e, ...patch } : e)));

  function hinzufuegen(dateien) {
    const neu = [...(dateien || [])].map((datei) => {
      const grund = vorabFehler(datei);
      return { key: ++nummer.current, datei, name: datei.name, bytes: datei.size, stand: grund ? "fehler" : "bereit", grund, endgueltig: Boolean(grund), prozent: 0 };
    });
    setListe((l) => [...l, ...neu]);
  }

  async function hochladen() {
    const dran = liste.filter((e) => e.stand === "bereit" || (e.stand === "fehler" && !e.endgueltig));
    setLaeuft(true);
    for (const e of dran) {
      aendern(e.key, { stand: "laeuft", grund: "", prozent: 0 });
      try {
        const klein = await fotoKleiner(e.datei);
        const fertig = await senden(token, klein, von.trim(), (prozent) => aendern(e.key, { prozent }));
        aendern(e.key, { stand: "fertig", id: fertig.id, name: fertig.name, bytes: fertig.bytes, datei: null });
      } catch (err) {
        aendern(e.key, { stand: "fehler", grund: err.message });
      }
    }
    setLaeuft(false);
  }

  async function entfernen(e) {
    if (e.stand === "fertig") {
      if (!window.confirm(`„${e.name}“ wieder löschen?`)) return;
      const res = await fetch(`/api/upload/${token}/dateien?id=${encodeURIComponent(e.id)}`, { method: "DELETE" }).catch(() => null);
      if (!res?.ok) {
        window.alert("Das Löschen hat nicht geklappt. Bitte noch einmal versuchen.");
        return;
      }
    }
    setListe((l) => l.filter((x) => x.key !== e.key));
  }

  const offen = liste.filter((e) => e.stand === "bereit" || (e.stand === "fehler" && !e.endgueltig)).length;
  const fertig = liste.filter((e) => e.stand === "fertig").length;
  const allesDa = fertig > 0 && offen === 0 && !laeuft;

  return (
    <section className="relative z-[1] mx-auto w-full max-w-2xl px-4 pb-20 pt-10 text-[13px] sm:px-5 sm:pt-14 sm:text-[15px]">
      <h1 className="text-[24px] font-semibold leading-tight text-[var(--tinte)] [overflow-wrap:anywhere] sm:text-[32px]">{titel}</h1>
      {hinweis ? <p className="mt-3 [overflow-wrap:anywhere]">{hinweis}</p> : null}
      <p className="mt-2 text-[var(--leise)]">Ohne Anmeldung. Offen bis {offenBis}.</p>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setZiehen(true);
        }}
        onDragLeave={() => setZiehen(false)}
        onDrop={(e) => {
          e.preventDefault();
          setZiehen(false);
          if (!laeuft) hinzufuegen(e.dataTransfer.files);
        }}
        className={`mt-6 rounded-[6px] border p-4 sm:p-6 ${ziehen ? "border-[var(--blau)] bg-[var(--mulde)]" : "border-[var(--linie)] bg-[var(--karte)]"}`}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" className={`${KNOPF_VOLL} hidden pointer-coarse:inline-flex`} disabled={laeuft} onClick={() => kamera.current?.click()}>
            Seite fotografieren
          </button>
          <button type="button" className={liste.length ? KNOPF_RAND : `${KNOPF_VOLL} pointer-coarse:border pointer-coarse:border-[var(--linie)] pointer-coarse:bg-[var(--karte)] pointer-coarse:text-[var(--tinte)]`} disabled={laeuft} onClick={() => dateiWahl.current?.click()}>
            Dateien auswählen
          </button>
        </div>
        <p className="mt-3 text-[12px] text-[var(--leise)] sm:text-[13px]">
          {ERLAUBT_TEXT}, je Datei höchstens 50 MB.<span className="pointer-coarse:hidden"> Sie können Dateien auch hierher ziehen.</span>
        </p>
        <input ref={kamera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { hinzufuegen(e.target.files); e.target.value = ""; }} />
        <input ref={dateiWahl} type="file" accept={ANNEHMEN} multiple className="hidden" aria-label="Dateien auswählen" onChange={(e) => { hinzufuegen(e.target.files); e.target.value = ""; }} />

        {liste.length ? (
          <ul className="mt-5 border-t border-[var(--linie)]">
            {liste.map((e) => (
              <li key={e.key} className="border-b border-[var(--linie)] py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--tinte)] [overflow-wrap:anywhere]">{e.name}</p>
                    <p className={`mt-0.5 text-[12px] ${e.stand === "fehler" ? "font-medium text-[#a3341c] in-data-[licht=gedimmt]:text-[#f0a08c]" : "text-[var(--leise)]"}`}>
                      {e.stand === "fehler" ? e.grund : null}
                      {e.stand === "bereit" ? groesse(e.bytes) : null}
                      {e.stand === "laeuft" ? (e.prozent < 100 ? `Lädt hoch, ${e.prozent} %` : "Wird gespeichert") : null}
                      {e.stand === "fertig" ? `Angekommen, ${groesse(e.bytes)}` : null}
                    </p>
                  </div>
                  {e.stand !== "laeuft" ? (
                    <button type="button" disabled={laeuft} onClick={() => entfernen(e)} className="-my-1 shrink-0 px-1 py-2 text-[12px] text-[var(--leise)] underline underline-offset-2 hover:text-[var(--tinte)] disabled:opacity-50 sm:text-[13px]">
                      {e.stand === "fertig" ? "Löschen" : "Entfernen"}
                    </button>
                  ) : null}
                </div>
                {e.stand === "laeuft" ? (
                  <div className="mt-2 h-1 bg-[var(--mulde)]" aria-hidden="true">
                    <div className="h-full bg-[var(--orange)] transition-[width]" style={{ width: `${e.prozent}%` }} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {offen || laeuft ? (
          <div className="mt-5">
            <label className="block">
              <span className="font-medium text-[var(--tinte)]">Name oder Kürzel (freiwillig)</span>
              <input
                value={von}
                onChange={(e) => setVon(e.target.value)}
                maxLength={60}
                disabled={laeuft}
                autoComplete="off"
                className="mt-1 block w-full rounded-[4px] border border-[var(--linie)] bg-[var(--papier)] px-3 py-2.5 text-[16px] text-[var(--tinte)] focus:border-[var(--blau)] focus:outline-none"
              />
            </label>
            <button type="button" className={`${KNOPF_VOLL} mt-3 w-full`} disabled={laeuft} onClick={hochladen}>
              {laeuft ? "Lädt hoch …" : offen === 1 ? "1 Datei hochladen" : `${offen} Dateien hochladen`}
            </button>
          </div>
        ) : null}

        <p role="status" className={allesDa ? "mt-5 border-l-4 border-[var(--orange)] bg-[var(--mulde)] px-3 py-2.5 font-medium text-[var(--tinte)]" : "sr-only"}>
          {allesDa ? `${fertig === 1 ? "Die Datei ist" : `${fertig} Dateien sind`} angekommen. Vielen Dank!` : ""}
        </p>
      </div>

      <p className="mt-4 text-[12px] text-[var(--leise)] sm:text-[13px]">
        Ihre Dateien sieht nur Jill Hils, andere mit diesem Link sehen sie nicht. Sie werden spätestens am {geloeschtAm} gelöscht.
      </p>
    </section>
  );
}
