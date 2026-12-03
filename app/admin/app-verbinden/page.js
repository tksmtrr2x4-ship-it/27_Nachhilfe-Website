"use client";

import { useEffect, useRef, useState } from "react";
import { useAdmin } from "@/components/admin/shell/AdminContext";

// Letzter Schritt der Anmeldung in der Apple-App: Wer hier ankommt, hat sich
// gerade im Browser angemeldet. Die Seite holt den Einmal-Code und gibt ihn an
// die App zurück (lib/auth/appCodes.js).
export default function AppVerbindenSeite() {
  const { adminFetch, pin } = useAdmin();
  const [fehler, setFehler] = useState("");
  const gestartet = useRef(false);

  useEffect(() => {
    if (gestartet.current) return;
    gestartet.current = true;
    (async () => {
      try {
        const aufgabe = new URLSearchParams(window.location.search).get("aufgabe") || "";
        const { code } = await adminFetch("/api/admin/app", { method: "POST", body: JSON.stringify({ aufgabe }) });
        // Die Browser-Sitzung wird nicht mehr gebraucht – die App bekommt eine eigene.
        await fetch("/api/admin/auth", { method: "DELETE", headers: { "x-admin-session": pin } }).catch(() => {});
        try {
          sessionStorage.removeItem("admin_session");
        } catch {
          // egal
        }
        window.location.replace(`lernsprung-verwaltung://anmeldung?code=${encodeURIComponent(code)}`);
      } catch (err) {
        setFehler(err.message);
      }
    })();
  }, [adminFetch, pin]);

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-6 text-center">
      <div className="ck-glas-stark w-full max-w-sm rounded-[var(--ck-r)] p-6">
        <h1 className="text-xl font-semibold">{fehler ? "Das hat nicht geklappt" : "App wird verbunden …"}</h1>
        <p className="mt-2 text-sm text-[var(--ck-muted)]">{fehler || "Dieses Fenster schließt sich gleich von selbst."}</p>
      </div>
    </div>
  );
}
