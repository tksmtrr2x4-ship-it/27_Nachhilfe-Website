"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/shell/AdminContext";
import { useDialogs } from "@/components/admin/ui";
import { beschriftung, feld, knopf, knopfPrimaer, meta, text } from "@/components/admin/management/sachlich";
import { ANSEHBAR, LAUFZEITEN, groesse, zeitText } from "@/lib/uploads/regeln";

// Upload-Links öffnen, teilen, schließen und die angekommenen Dateien ansehen.
// Als eigene Ansicht (Schüler:innen → Uploads) mit allen Links oder im
// Schülerprofil (studentId) nur mit den Links dieser Akte.
//
// Solange ein Link offen ist, wird alle 10 Sekunden nachgesehen – so taucht
// ein Foto aus der laufenden Stunde von selbst auf.
const TAKT = 10_000;

export default function UploadKanaele({ studentId = "", studentName = "" }) {
  const { adminFetch, client, notify } = useAdmin();
  const { confirm } = useDialogs();
  const [kanaele, setKanaele] = useState(null);
  const [neu, setNeu] = useState(false);

  const laden = useCallback(async () => {
    try {
      const daten = await adminFetch(`/api/admin/uploads${studentId ? `?studentId=${encodeURIComponent(studentId)}` : ""}`);
      setKanaele(daten.kanaele);
    } catch (err) {
      notify(err.message);
    }
  }, [adminFetch, notify, studentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    laden();
  }, [laden]);

  const einerOffen = Boolean(kanaele?.some((k) => k.offen));
  useEffect(() => {
    if (!einerOffen) return undefined;
    const t = setInterval(() => document.visibilityState === "visible" && laden(), TAKT);
    return () => clearInterval(t);
  }, [einerOffen, laden]);

  // Eine Aktion ausführen, melden, neu laden.
  async function tun(arbeit, meldung) {
    try {
      await arbeit();
      if (meldung) notify(meldung);
    } catch (err) {
      notify(err.message);
    }
    await laden();
  }

  const patch = (body) => adminFetch("/api/admin/uploads", { method: "PATCH", body: JSON.stringify(body) });

  async function kanalLoeschen(k) {
    const n = k.dateien.length;
    const ok = await confirm({
      title: `„${k.titel}“ löschen?`,
      message: n ? `${n === 1 ? "Die Datei wird" : `Alle ${n} Dateien werden`} endgültig gelöscht. Sie liegen nicht in der Datensicherung.` : "Der Link funktioniert danach nicht mehr.",
      confirmLabel: "Endgültig löschen",
      danger: true,
    });
    if (ok) await tun(() => adminFetch(`/api/admin/uploads?id=${encodeURIComponent(k.id)}`, { method: "DELETE" }), "Upload-Link gelöscht.");
  }

  async function dateiLoeschen(k, d) {
    const ok = await confirm({ title: `„${d.name}“ löschen?`, message: "Die Datei wird endgültig gelöscht.", confirmLabel: "Löschen", danger: true });
    if (ok) await tun(() => adminFetch(`/api/admin/uploads/${k.id}/${d.id}`, { method: "DELETE" }));
  }

  const adresse = (k, d) => `/api/admin/uploads/${k.id}/${d.id}`;

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold text-[var(--ck-text)]">Upload-Links</h3>
        {!neu ? (
          <button type="button" className={knopfPrimaer} onClick={() => setNeu(true)}>
            Upload-Link öffnen
          </button>
        ) : null}
      </div>
      <p className={`mt-1 ${meta}`}>
        Wer den Link hat, gibt ohne Anmeldung Dateien ab, zum Beispiel Fotos vom Heft. Andere Abgaben sieht dort niemand.
      </p>

      {neu ? (
        <NeuerKanal
          studentId={studentId}
          studentName={studentName}
          adminFetch={adminFetch}
          onAbbrechen={() => setNeu(false)}
          onAnlegen={(form) =>
            tun(async () => {
              await adminFetch("/api/admin/uploads", { method: "POST", body: JSON.stringify(form) });
              setNeu(false);
            }, "Upload-Link ist offen.")
          }
        />
      ) : null}

      {kanaele === null ? <p className={`mt-4 ${meta}`}>Lädt …</p> : null}
      {kanaele?.length === 0 && !neu ? <p className={`mt-4 ${text}`}>Noch kein Upload-Link.</p> : null}

      <div className="mt-4 space-y-4">
        {kanaele?.map((k) => (
          <Kanal
            key={k.id}
            k={k}
            zeigeAkte={!studentId}
            notify={notify}
            onSchliessen={() => tun(() => patch({ id: k.id, aktion: "schliessen" }), "Upload-Link ist geschlossen.")}
            onOeffnen={(tage) => tun(() => patch({ id: k.id, aktion: "oeffnen", tage }), "Upload-Link ist offen.")}
            onLoeschen={() => kanalLoeschen(k)}
            onAnsehen={(d) => tun(() => client.open(adresse(k, d)))}
            onLaden={(dateien) =>
              tun(async () => {
                for (const d of dateien) await client.download(adresse(k, d), d.name);
              })
            }
            onDateiLoeschen={(d) => dateiLoeschen(k, d)}
          />
        ))}
      </div>
    </div>
  );
}

function NeuerKanal({ studentId, studentName, adminFetch, onAnlegen, onAbbrechen }) {
  const [form, setForm] = useState({ titel: "Heftaufschrieb hochladen", hinweis: "", tage: 7, studentId });
  const [kinder, setKinder] = useState([]);
  const [busy, setBusy] = useState(false);
  const setze = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));

  useEffect(() => {
    if (studentId) return;
    adminFetch("/api/admin/students")
      .then((d) => setKinder(d.students || []))
      .catch(() => null); // Dann eben ohne Zuordnung.
  }, [adminFetch, studentId]);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onAnlegen(form);
        setBusy(false);
      }}
      className="mt-4 grid gap-3 rounded-[6px] border border-[var(--ck-line)] p-3 sm:grid-cols-2 sm:p-4"
    >
      <label className="min-w-0 sm:col-span-2">
        <span className={beschriftung}>Überschrift auf der Seite</span>
        <input className={`${feld} mt-1`} value={form.titel} onChange={setze("titel")} maxLength={80} required />
      </label>
      <label className="min-w-0 sm:col-span-2">
        <span className={beschriftung}>Hinweis (freiwillig)</span>
        <input className={`${feld} mt-1`} value={form.hinweis} onChange={setze("hinweis")} maxLength={300} placeholder="z. B. Bitte die Seiten 12 bis 14 fotografieren" />
      </label>
      <label className="min-w-0">
        <span className={beschriftung}>Offen für</span>
        <select className={`${feld} mt-1`} value={form.tage} onChange={setze("tage")}>
          {LAUFZEITEN.map(([t, name]) => (
            <option key={t} value={t}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {studentId ? (
        <div className="min-w-0">
          <span className={beschriftung}>Schülerakte</span>
          <p className={`mt-2.5 ${text}`}>{studentName}</p>
        </div>
      ) : (
        <label className="min-w-0">
          <span className={beschriftung}>Schülerakte</span>
          <select className={`${feld} mt-1`} value={form.studentId} onChange={setze("studentId")}>
            <option value="">Ohne Akte</option>
            {kinder.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className={`${meta} sm:col-span-2`}>Überschrift und Hinweis sieht jede Person mit dem Link, die Schülerakte nicht.</p>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button className={knopfPrimaer} disabled={busy}>
          Link öffnen
        </button>
        <button type="button" className={knopf} onClick={onAbbrechen}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

function Kanal({ k, zeigeAkte, notify, onSchliessen, onOeffnen, onLoeschen, onAnsehen, onLaden, onDateiLoeschen }) {
  const [qr, setQr] = useState(false);
  const neue = k.dateien.filter((d) => !d.gesehenAm).length;

  async function teilen() {
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ title: k.titel, url: k.link });
      else {
        await navigator.clipboard.writeText(k.link);
        notify("Link kopiert.");
      }
    } catch (err) {
      if (err?.name !== "AbortError") notify(`Kopieren ging nicht. Der Link: ${k.link}`);
    }
  }

  return (
    <section className="min-w-0 rounded-[6px] border border-[var(--ck-line)]">
      <div className="p-3 sm:p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h4 className={`${text} min-w-0 font-semibold [overflow-wrap:anywhere]`}>{k.titel}</h4>
          <span className={`text-[12px] font-semibold ${k.offen ? "text-[var(--ck-pos)]" : "text-[var(--ck-muted)]"}`}>
            {k.offen ? `Offen bis ${zeitText(k.offenBis, { uhrzeit: true })}` : "Geschlossen"}
          </span>
        </div>
        {k.hinweis ? <p className={`mt-1 ${text} [overflow-wrap:anywhere]`}>{k.hinweis}</p> : null}
        <p className={`mt-1 ${meta}`}>
          {zeigeAkte ? `${k.studentName ? `Akte ${k.studentName}` : "Ohne Akte"}. ` : ""}Link und Dateien werden am {zeitText(k.loeschenAb)} automatisch gelöscht.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {k.offen ? (
            <>
              <button type="button" className={knopfPrimaer} onClick={teilen}>
                Link teilen
              </button>
              <button type="button" className={knopf} aria-expanded={qr} onClick={() => setQr((v) => !v)}>
                {qr ? "QR-Code ausblenden" : "QR-Code zeigen"}
              </button>
              <button type="button" className={knopf} onClick={onSchliessen}>
                Schließen
              </button>
            </>
          ) : (
            <button type="button" className={knopf} onClick={() => onOeffnen(7)}>
              Für 7 Tage wieder öffnen
            </button>
          )}
          <button type="button" className={`${knopf} !text-[var(--ck-neg)]`} onClick={onLoeschen}>
            Löschen
          </button>
        </div>

        {qr && k.qr ? (
          <div className="mt-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={k.qr} alt="QR-Code zum Upload-Link" width={220} height={220} className="rounded-[4px] bg-white" />
            <p className={`mt-2 ${meta} [overflow-wrap:anywhere]`}>{k.link}</p>
          </div>
        ) : null}
      </div>

      <div className="border-t border-[var(--ck-line)] px-3 py-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2 py-1">
          <p className={meta}>
            {k.dateien.length === 0 ? "Noch nichts angekommen." : `${k.dateien.length} ${k.dateien.length === 1 ? "Datei" : "Dateien"}${neue ? `, ${neue} neu` : ""}`}
          </p>
          {k.dateien.length > 1 ? (
            <button type="button" className={knopf} onClick={() => onLaden(k.dateien)}>
              Alle laden
            </button>
          ) : null}
        </div>
        <ul>
          {k.dateien.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-[var(--ck-line)] py-2.5">
              <div className="min-w-0 flex-1 basis-48">
                <p className={`${text} [overflow-wrap:anywhere] ${d.gesehenAm ? "" : "font-semibold"}`}>{d.name}</p>
                <p className={`${meta} [overflow-wrap:anywhere]`}>
                  {d.gesehenAm ? "" : "Neu, "}
                  {d.von ? `von ${d.von}, ` : ""}
                  {zeitText(d.hochgeladenAm, { uhrzeit: true })}, {groesse(d.bytes)}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ANSEHBAR.includes(d.endung) ? (
                  <button type="button" className={knopf} onClick={() => onAnsehen(d)}>
                    Ansehen
                  </button>
                ) : null}
                <button type="button" className={knopf} onClick={() => onLaden([d])} title="Herunterladen">
                  Laden
                </button>
                <button type="button" className={knopf} onClick={() => onDateiLoeschen(d)}>
                  Löschen
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
