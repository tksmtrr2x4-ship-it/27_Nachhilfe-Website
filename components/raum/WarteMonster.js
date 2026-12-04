"use client";

import { useEffect, useState } from "react";
import Picture from "@/components/Picture";
import { BILD } from "@/components/Monster";

// Im Warteraum hängt das Lernsprung-Monster wie eine Fledermaus kopfüber
// oben links aus dem Bildschirmrand, schaukelt ein wenig und erinnert an ein
// paar Dinge für die Stunde. Bewusst schlicht: hereinschwingen, schaukeln,
// Sprechblase wechselt. Wer „Bewegung reduzieren“ eingestellt hat, sieht es
// still.

export const ERINNERUNGEN = [
  "Hast du dein Unterrichtsmaterial parat?",
  "Stift und Papier griffbereit?",
  "Hast du deine Fragen notiert?",
  "Ist dein Handy auf lautlos?",
  "Hausaufgaben schon zur Hand?",
  "Sitzt du an einem ruhigen Platz?",
  "Ein Glas Wasser in der Nähe?",
];

export default function WarteMonster({ alle = 6500 }) {
  const [nr, setNr] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNr((n) => (n + 1) % ERINNERUNGEN.length), alle);
    return () => clearInterval(t);
  }, [alle]);

  return (
    <div className="ls-wm pointer-events-none absolute left-0 top-0 z-10 flex items-start" aria-hidden="true">
      <div className="ls-wm-faden">
        <div className="ls-wm-figur">
          <Picture image={BILD} decorative className="block h-auto w-full" />
        </div>
      </div>
      <p key={nr} className="ls-wm-blase">
        {ERINNERUNGEN[nr]}
      </p>
      <style>{`
        .ls-wm { padding-left: max(12px, env(safe-area-inset-left)); }
        .ls-wm-faden { width: clamp(112px, 30vw, 180px); margin-top: calc(-0.2 * clamp(112px, 30vw, 180px)); transform-origin: 50% 0; animation: ls-wm-rein .9s cubic-bezier(.34,1.56,.64,1) both, ls-wm-schaukeln 3.4s ease-in-out .9s infinite; }
        .ls-wm-figur { transform: rotate(180deg); filter: drop-shadow(0 8px 18px rgba(0,0,0,.45)); }
        .ls-wm-blase { position: relative; margin: calc(max(14px, env(safe-area-inset-top)) + clamp(52px, 14vw, 92px)) 12px 0 4px; max-width: min(260px, calc(100vw - 150px)); border-radius: 14px; background: #fff; color: #18324a; padding: 10px 14px; font-size: 15px; font-weight: 600; line-height: 1.3; box-shadow: 0 10px 30px rgba(0,0,0,.35); animation: ls-wm-blase .45s ease-out both; }
        .ls-wm-blase::before { content: ""; position: absolute; left: -7px; top: 14px; width: 14px; height: 14px; background: #fff; transform: rotate(45deg); border-radius: 2px; }
        @keyframes ls-wm-rein { from { transform: translateY(-110%) rotate(0deg); } to { transform: translateY(0) rotate(0deg); } }
        @keyframes ls-wm-schaukeln { 0%, 100% { transform: rotate(-5deg); } 50% { transform: rotate(5deg); } }
        @keyframes ls-wm-blase { from { opacity: 0; transform: translateY(-4px) scale(.96); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .ls-wm-faden, .ls-wm-blase { animation: none; } }
      `}</style>
    </div>
  );
}
