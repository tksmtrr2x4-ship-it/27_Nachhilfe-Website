"use client";

import { useEffect, useRef } from "react";
import Monster from "@/components/Monster";
import { PAUSE_COOKIE, pauseCookie } from "@/lib/weihnachtspause";

// Hinweisfenster zur Weihnachtspause auf der Startseite. Ob es überhaupt
// gerendert wird, entscheidet app/page.js (Zeitraum und Cookie).
//
// Ein echtes <dialog>: Fokus, Escape und der gesperrte Hintergrund kommen vom
// Browser. Aussehen und Schneefall stehen in app/globals.css (.pause-*).

// Feste, gestreute Werte statt Zufall – Server und Browser müssen dasselbe
// rendern.
const FLOCKEN = Array.from({ length: 38 }, (_, i) => ({
  "--x": `${(i * 61.8 + 4) % 100}%`,
  "--y": `${(i * 37 + 9) % 88}%`,
  "--g": `${3 + ((i * 7) % 5)}px`,
  "--dauer": `${7 + ((i * 5) % 8)}s`,
  "--start": `${-((i * 2.7) % 15)}s`,
  "--wind": `${((i * 13) % 37) - 18}px`,
  opacity: 0.45 + ((i * 3) % 5) / 10,
}));

export default function Weihnachtspause() {
  const fenster = useRef(null);
  const knopf = useRef(null);

  useEffect(() => {
    const dialog = fenster.current;
    // Auch hier nachsehen: „Zurück" im Browser zeigt die Seite aus dem
    // Zwischenspeicher, ohne dass der Server den Cookie gesehen hätte.
    const geschlossen = document.cookie.split("; ").some((c) => c.startsWith(`${PAUSE_COOKIE}=`));
    if (!dialog || dialog.open || geschlossen) return;
    dialog.showModal();
    knopf.current?.focus({ preventScroll: true });
  }, []);

  const schliessen = () => fenster.current?.close();

  return (
    <dialog
      ref={fenster}
      className="pause"
      aria-labelledby="pause-titel"
      aria-describedby="pause-text"
      onClose={() => {
        document.cookie = pauseCookie({ sicher: window.location.protocol === "https:" });
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) schliessen();
      }}
    >
      <div className="pause-karte">
        <div className="pause-schnee" aria-hidden="true">
          {FLOCKEN.map((stil, i) => (
            <span key={i} style={stil} />
          ))}
        </div>

        <button type="button" onClick={schliessen} aria-label="Hinweis schließen" className="pause-zu">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <div className="pause-szene">
          <svg className="pause-huegel" viewBox="0 0 480 90" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 46 C 90 8, 170 12, 250 34 S 400 58, 480 22 V90 H0Z" fill="#cfdfe8" />
            <path d="M0 66 C 80 40, 150 28, 240 32 S 390 66, 480 48 V90 H0Z" fill="var(--etikett)" />
          </svg>
          <Monster size={150} laune="lachen" muetze loading="eager" />
        </div>

        <div className="pause-blatt">
          <p className="font-hand text-[1.75rem] leading-none text-[#9a4b08]">Frohe Weihnachten!</p>
          <h2 id="pause-titel" className="mt-2 text-[clamp(1.6rem,6vw,2.05rem)] font-semibold leading-[1.1] !text-[#18324a]">
            Wir machen Weihnachtspause.
          </h2>
          <div id="pause-text">
            <dl className="mt-4 grid gap-2.5 text-left min-[420px]:grid-cols-2">
              <div className="rounded-xl border-[1.5px] border-dashed border-[#c9b795] px-4 py-3">
                <dt className="text-[14px] font-semibold text-[#5e5242]">Nicht erreichbar</dt>
                <dd className="serif mt-0.5 text-[1.05rem] font-semibold min-[420px]:text-[1.15rem] leading-snug text-[#18324a]">
                  <span className="whitespace-nowrap min-[420px]:block">24. Dezember</span>{" "}
                  <span className="whitespace-nowrap min-[420px]:block">bis 6. Januar 2027</span>
                </dd>
              </div>
              <div className="rounded-xl bg-[#1f4e6e] px-4 py-3">
                <dt className="text-[14px] font-semibold text-[#f8c38e]">Wieder für Sie da</dt>
                <dd className="serif mt-0.5 text-[1.05rem] font-semibold min-[420px]:text-[1.15rem] leading-snug text-[#fbf6ee]">
                  <span className="whitespace-nowrap min-[420px]:block">ab Donnerstag,</span>{" "}
                  <span className="whitespace-nowrap min-[420px]:block">7. Januar 2027</span>
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-[16px] leading-relaxed text-[#384757]">
              Über Weihnachten und Neujahr findet kein Unterricht statt. Nachrichten beantworten wir nach der
              Pause. Schöne Feiertage und einen guten Start ins neue Jahr!
            </p>
          </div>
          <button ref={knopf} type="button" onClick={schliessen} className="knopf knopf-orange mt-5 w-full">
            Alles klar, bis im neuen Jahr
          </button>
        </div>
      </div>
    </dialog>
  );
}
