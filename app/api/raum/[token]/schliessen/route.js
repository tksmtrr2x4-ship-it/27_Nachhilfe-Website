import { teilnehmerFuer } from "@/lib/raum/zugang";
import { raumBeenden } from "@/lib/raum/hub";
import { alleLoeschen } from "@/lib/raum/unterlagen";
import { geschlossenMarkieren } from "@/lib/raum/raeume";
import { abrechenbarNachStunde, rechnungNachStunde } from "@/lib/invoicing/nachStunde";

// Jill schließt den Raum am Ende der Stunde: Alle Unterlagen werden vom
// Server gelöscht, der Gast verlässt den Raum und kommt danach nicht mehr
// hinein. Öffnet Jill den Raum später erneut aus der Verwaltung, ist er
// wieder offen (app/api/admin/raum).
//
// Auf Wunsch ({ rechnung: true }) wird vorher die Rechnung ausgestellt und
// versendet (lib/invoicing/nachStunde.js). Der Gast erfährt auf seiner
// Abschlussseite, ob sie schon unterwegs ist.
export async function POST(request, { params }) {
  const { token } = await params;
  const t = await teilnehmerFuer(token, request.headers.get("x-raum-ticket"));
  if (t.fehler) return Response.json({ error: t.fehler }, { status: t.status });
  if (t.rolle !== "host") return Response.json({ error: "Nur für Jill." }, { status: 403 });
  const body = await request.json().catch(() => ({}));

  let rechnung = null;
  if (body?.rechnung === true) {
    try {
      rechnung = await rechnungNachStunde(t.booking._id);
    } catch (err) {
      rechnung = { status: "fehler", fehler: String(err?.message || "unbekannter Fehler").replace(/[.\s]+$/, "") };
    }
  }

  const geloescht = await alleLoeschen(t.booking._id);
  await geschlossenMarkieren(t.booking, new Date().toISOString());
  // Was der Gast zum Abschluss liest.
  const kostenpflichtig = abrechenbarNachStunde(t.booking);
  raumBeenden(token, { rechnung: rechnung?.status === "gesendet" ? "gesendet" : kostenpflichtig ? "folgt" : null });
  return Response.json({ ok: true, geloescht, rechnung });
}
