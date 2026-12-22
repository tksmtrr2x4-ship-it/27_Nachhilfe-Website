import QRCode from "qrcode";
import { isAdminAuthorized, forbiddenResponse } from "@/lib/auth";
import { siteOrigin } from "@/lib/mailBrief";
import { kanaeleMitDateien, kanalAnlegen, kanalLoeschen, kanalOeffnen, kanalSchliessen } from "@/lib/uploads/kanaele";

// Upload-Kanäle verwalten (Schüler:innen → Uploads und im Schülerprofil).
//   GET    – ?studentId= nur die Kanäle einer Akte
//   POST   – { titel, hinweis, tage, studentId? } öffnen
//   PATCH  – { id, aktion: "schliessen" | "oeffnen", tage }
//   DELETE – ?id=  Kanal samt Dateien löschen
export const dynamic = "force-dynamic";

const fehlt = () => Response.json({ error: "Upload-Link nicht gefunden." }, { status: 404 });

async function fuerListe({ _id, token, ...k }) {
  const link = `${siteOrigin()}/hochladen/${token}`;
  return { ...k, id: _id, link, qr: k.offen ? await QRCode.toDataURL(link, { margin: 1, width: 320 }) : null };
}

export async function GET(request) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const studentId = new URL(request.url).searchParams.get("studentId") || undefined;
  const kanaele = await Promise.all((await kanaeleMitDateien({ studentId })).map(fuerListe));
  return Response.json({ kanaele }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const body = await request.json().catch(() => ({}));
  try {
    const kanal = await kanalAnlegen({ titel: body.titel, hinweis: body.hinweis, tage: body.tage, studentId: body.studentId });
    return Response.json({ id: kanal._id });
  } catch (err) {
    if (!err?.status) throw err;
    return Response.json({ error: err.message }, { status: err.status });
  }
}

export async function PATCH(request) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const body = await request.json().catch(() => ({}));
  if (!["schliessen", "oeffnen"].includes(body.aktion)) return Response.json({ error: "Unbekannte Aktion." }, { status: 400 });
  const kanal = body.aktion === "schliessen" ? await kanalSchliessen(body.id) : await kanalOeffnen(body.id, body.tage);
  return kanal ? Response.json({ ok: true }) : fehlt();
}

export async function DELETE(request) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const id = new URL(request.url).searchParams.get("id") || "";
  return (await kanalLoeschen(id)) ? Response.json({ ok: true }) : fehlt();
}
