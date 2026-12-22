import crypto from "crypto";
import { getDb } from "@/lib/mongo";
import { dateienVon, kanalOrdner, ordnerLoeschen } from "@/lib/uploads/ablage";
import { istOffen, kurzText, loeschenAb, offenBisAb } from "@/lib/uploads/regeln";

// Upload-Kanäle in der Datenbank: Titel, Link, Laufzeit und – wenn gewollt –
// die Schülerakte, zu der die Dateien gehören. Die Dateien selbst liegen auf
// der Platte (lib/uploads/ablage.js).

async function col() {
  return (await getDb()).collection("upload_kanaele");
}

async function studentIdPruefen(studentId) {
  if (!studentId) return null;
  const kind = await (await getDb()).collection("students").findOne({ _id: String(studentId) }, { projection: { _id: 1 } });
  if (!kind) throw Object.assign(new Error("Profil nicht gefunden."), { status: 404 });
  return kind._id;
}

export async function kanalAnlegen({ titel, hinweis, tage, studentId }) {
  const kanal = {
    _id: `kanal-${crypto.randomBytes(8).toString("hex")}`,
    token: crypto.randomBytes(16).toString("hex"),
    titel: kurzText(titel, 80) || "Dateien abgeben",
    hinweis: kurzText(hinweis, 300),
    studentId: await studentIdPruefen(studentId),
    erstelltAm: new Date().toISOString(),
    offenBis: offenBisAb(tage),
    geschlossenAt: null,
  };
  await (await col()).insertOne(kanal);
  return kanal;
}

export async function kanalHolen(id) {
  return (await col()).findOne({ _id: String(id || "") });
}

export async function kanalFuerToken(token) {
  if (!/^[a-f0-9]{32}$/.test(String(token || ""))) return null;
  return (await col()).findOne({ token: String(token) });
}

export async function kanalSchliessen(id) {
  return (await col()).findOneAndUpdate({ _id: String(id) }, { $set: { geschlossenAt: new Date().toISOString() } }, { returnDocument: "after" });
}

// Wieder öffnen oder verlängern – die Laufzeit zählt ab jetzt.
export async function kanalOeffnen(id, tage) {
  return (await col()).findOneAndUpdate({ _id: String(id) }, { $set: { geschlossenAt: null, offenBis: offenBisAb(tage) } }, { returnDocument: "after" });
}

// Erst der Eintrag, dann die Dateien: Danach nimmt der Kanal nichts mehr an.
export async function kanalLoeschen(id) {
  const res = await (await col()).deleteOne({ _id: String(id) });
  if (res.deletedCount) await ordnerLoeschen(String(id));
  return res.deletedCount === 1;
}

export async function kanaeleVonSchueler(studentId) {
  return (await col()).find({ studentId: String(studentId) }).toArray();
}

export async function kanaeleMitDateien({ studentId } = {}) {
  const kanaele = await (await col()).find(studentId ? { studentId: String(studentId) } : {}).sort({ erstelltAm: -1 }).limit(200).toArray();
  const ids = [...new Set(kanaele.map((k) => k.studentId).filter(Boolean))];
  const kinder = await (await getDb()).collection("students").find({ _id: { $in: ids } }).project({ name: 1 }).toArray();
  const namen = new Map(kinder.map((k) => [k._id, k.name]));
  return Promise.all(
    kanaele.map(async (k) => ({
      ...k,
      offen: istOffen(k),
      loeschenAb: new Date(loeschenAb(k)).toISOString(),
      studentName: namen.get(k.studentId) || "",
      dateien: (await dateienVon(k._id)).slice().reverse(),
    }))
  );
}

// Für den Hinweis auf der Übersicht.
export async function neueUploads() {
  const listen = await Promise.all((await kanalOrdner()).map((id) => dateienVon(id).catch(() => [])));
  return listen.flat().filter((d) => !d.gesehenAm).length;
}

// Sicherheitsnetz (stündlich, lib/raum/aufraeumen.js): abgelaufene Kanäle
// samt Dateien löschen, dazu Ordner ohne Kanal.
export async function kanaeleAufraeumen(jetzt = Date.now()) {
  const alle = await (await col()).find({}).toArray();
  let n = 0;
  for (const k of alle) if (loeschenAb(k) <= jetzt && (await kanalLoeschen(k._id))) n++;
  // Erst die Ordner, dann die Kanäle lesen: Ein eben angelegter Kanal kann so
  // nicht als verwaist gelten.
  const vorhanden = await kanalOrdner();
  const bekannt = new Set((await (await col()).find({}).project({ _id: 1 }).toArray()).map((k) => k._id));
  for (const id of vorhanden) {
    if (bekannt.has(id)) continue;
    await ordnerLoeschen(id);
    n++;
  }
  return n;
}
