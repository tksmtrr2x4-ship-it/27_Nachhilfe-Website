import { ablegen, dateiLoeschen } from "@/lib/uploads/ablage";
import { kanalFuerToken } from "@/lib/uploads/kanaele";
import { MAX_BYTES, istOffen } from "@/lib/uploads/regeln";

// Öffentlicher Upload über einen Kanal-Link – ohne Anmeldung, der Token ist
// der Schlüssel. Es gibt bewusst kein GET: Niemand sieht, was andere
// abgegeben haben. Gespeichert werden Datei, Uhrzeit und der freiwillige
// Name, keine IP-Adresse.
//   POST   – Datei als Rohdaten, Name im Kopf x-datei-name, x-von (freiwillig)
//   DELETE – ?id=  eigene Datei zurücknehmen; die lange Zufalls-ID kennt nur,
//            wer sie hochgeladen hat
export const dynamic = "force-dynamic";

function kopf(request, name) {
  try {
    return decodeURIComponent(request.headers.get(name) || "");
  } catch {
    return "";
  }
}

function antwortFehler(err) {
  if (!err?.status) console.error("[uploads]", err?.code || err?.name || "Fehler");
  return Response.json({ error: err?.status ? err.message : "Das hat nicht geklappt. Bitte noch einmal versuchen." }, { status: err?.status || 500 });
}

const zu = () => Response.json({ error: "Dieser Upload-Link ist geschlossen." }, { status: 410 });

export async function POST(request, { params }) {
  const { token } = await params;
  try {
    const kanal = await kanalFuerToken(token);
    if (!istOffen(kanal)) return zu();
    if (Number(request.headers.get("content-length")) > MAX_BYTES) {
      return Response.json({ error: "Die Datei ist zu groß (höchstens 50 MB)." }, { status: 413 });
    }
    const datei = await ablegen(kanal._id, {
      name: kopf(request, "x-datei-name"),
      von: kopf(request, "x-von"),
      strom: request.body,
      nochOffen: async () => istOffen(await kanalFuerToken(token)),
    });
    return Response.json({ datei: { id: datei.id, name: datei.name, bytes: datei.bytes } });
  } catch (err) {
    return antwortFehler(err);
  }
}

export async function DELETE(request, { params }) {
  const { token } = await params;
  try {
    const kanal = await kanalFuerToken(token);
    if (!istOffen(kanal)) return zu();
    await dateiLoeschen(kanal._id, new URL(request.url).searchParams.get("id") || "");
    return Response.json({ ok: true });
  } catch (err) {
    return antwortFehler(err);
  }
}
