import fs from "fs";
import { Readable } from "stream";
import { isAdminAuthorized, forbiddenResponse } from "@/lib/auth";
import { alsGesehen, dateiHolen, dateiLoeschen } from "@/lib/uploads/ablage";

// Eine abgegebene Datei ansehen/herunterladen oder löschen. Der Typ kommt aus
// der festen Liste in lib/uploads/regeln.js, nie vom Absender.
export const dynamic = "force-dynamic";

function antwortFehler(err) {
  return Response.json({ error: err?.status ? err.message : "Das hat nicht geklappt." }, { status: err?.status || 500 });
}

export async function GET(request, { params }) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const { id, datei: dateiId } = await params;
  try {
    const { datei, typ, pfad } = await dateiHolen(id, dateiId);
    const { size } = await fs.promises.stat(pfad);
    await alsGesehen(id, dateiId);
    const ascii = datei.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    return new Response(Readable.toWeb(fs.createReadStream(pfad)), {
      headers: {
        "Content-Type": typ,
        "Content-Length": String(size),
        "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(datei.name)}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return antwortFehler(err);
  }
}

export async function DELETE(request, { params }) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const { id, datei } = await params;
  try {
    const weg = await dateiLoeschen(id, datei);
    return weg ? Response.json({ ok: true }) : Response.json({ error: "Datei nicht gefunden." }, { status: 404 });
  } catch (err) {
    return antwortFehler(err);
  }
}
