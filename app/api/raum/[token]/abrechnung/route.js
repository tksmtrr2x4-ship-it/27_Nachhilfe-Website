import { teilnehmerFuer } from "@/lib/raum/zugang";
import { vorschauNachStunde } from "@/lib/invoicing/nachStunde";

// Für Jill beim Beenden: Lässt sich für diese Stunde gleich eine Rechnung
// ausstellen und senden – und über welchen Betrag an wen?
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { token } = await params;
  const t = await teilnehmerFuer(token, request.headers.get("x-raum-ticket"));
  if (t.fehler) return Response.json({ error: t.fehler }, { status: t.status });
  if (t.rolle !== "host") return Response.json({ error: "Nur für Jill." }, { status: 403 });
  return Response.json(vorschauNachStunde(t.booking), { headers: { "Cache-Control": "no-store" } });
}
