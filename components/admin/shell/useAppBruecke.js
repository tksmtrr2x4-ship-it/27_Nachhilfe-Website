"use client";

import { useEffect } from "react";
import { areaForPath } from "@/lib/admin/nav";
import { anApp, inApp } from "@/lib/admin/app";
import { STUNDE_GEAENDERT } from "@/components/admin/shell/stunde";

// Was Verwaltung und Apple-App einander sagen:
//   Seite → App   ort (aktuelle Adresse), gehe (Link in einen anderen Bereich),
//                 dialog (Blatt offen/zu – die App blendet dann ihre Leisten aus)
//   App → Seite   Ereignis ls:gehe (Adresse öffnen), ls:aktualisieren
export default function useAppBruecke({ pathname, router, params }) {
  const suche = params.toString();

  useEffect(() => {
    anApp({ art: "ort", pfad: suche ? `${pathname}?${suche}` : pathname });
  }, [pathname, suche]);

  useEffect(() => {
    if (!inApp()) return undefined;
    const gehe = (e) => typeof e.detail === "string" && e.detail.startsWith("/admin") && router.push(e.detail);
    const neu = () => window.dispatchEvent(new Event(STUNDE_GEAENDERT));
    window.addEventListener("ls:gehe", gehe);
    window.addEventListener("ls:aktualisieren", neu);
    return () => {
      window.removeEventListener("ls:gehe", gehe);
      window.removeEventListener("ls:aktualisieren", neu);
    };
  }, [router]);

  // Link in einen anderen Bereich: Die App wechselt den Tab, diese Seite bleibt.
  useEffect(() => {
    if (!inApp()) return undefined;
    const klick = (e) => {
      const a = e.target.closest?.('a[href^="/admin"]');
      if (!a || e.defaultPrevented || a.target === "_blank") return;
      const ziel = new URL(a.href);
      if (ziel.pathname.startsWith("/admin/kommunikation") || areaForPath(ziel.pathname)?.slug !== areaForPath(window.location.pathname)?.slug) {
        e.preventDefault();
        e.stopPropagation();
        anApp({ art: "gehe", pfad: ziel.pathname + ziel.search });
      }
    };
    document.addEventListener("click", klick, true);
    return () => document.removeEventListener("click", klick, true);
  }, []);

  useEffect(() => {
    if (!inApp()) return undefined;
    let offen = false;
    let wartet = 0;
    const pruefe = () => {
      wartet = 0;
      const jetzt = Boolean(document.querySelector('[aria-modal="true"]'));
      if (jetzt !== offen) {
        offen = jetzt;
        anApp({ art: "dialog", offen });
      }
    };
    const beobachter = new MutationObserver(() => {
      if (!wartet) wartet = requestAnimationFrame(pruefe);
    });
    beobachter.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-modal"] });
    pruefe();
    return () => {
      beobachter.disconnect();
      if (wartet) cancelAnimationFrame(wartet);
    };
  }, []);
}
