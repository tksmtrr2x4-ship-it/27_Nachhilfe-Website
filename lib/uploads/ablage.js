import crypto from "crypto";
import fs from "fs/promises";
import { createWriteStream } from "fs";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { MAX_ALLE, MAX_BYTES, MAX_DATEIEN, MAX_KANAL, TYPEN, ERLAUBT_TEXT, freierName, kurzText, sichererName, typErkennen } from "@/lib/uploads/regeln";

// Dateien der Upload-Kanäle: nur auf der Platte, ein Ordner je Kanal mit
// index.json – wie die Unterlagen im Unterrichtsraum (lib/raum/unterlagen.js).
//
// Sie liegen im Unterordner „.kanaele“ derselben Ablage (RAUM_DATEIEN_PATH,
// Server: /var/lib/lernsprung-raum) und damit außerhalb der täglichen
// Sicherung: Gelöscht ist gelöscht. Der Punkt im Namen ist wichtig – das
// Aufräumen der Unterlagen überspringt solche Ordner.
//
// Anders als dort laden hier mehrere Leute gleichzeitig hoch. Deshalb läuft
// der Datenstrom außerhalb der Sperre in eine Zwischendatei; gesperrt wird nur
// das kurze Eintragen.

const GLEICHZEITIG = 12;
const zustand = (globalThis.__lernsprungUploads ??= { sperren: new Map(), aktiv: 0 });

function fehler(text, status) {
  return Object.assign(new Error(text), { status });
}

function wurzel() {
  const konfig = process.env.RAUM_DATEIEN_PATH?.trim();
  const basis = konfig ? path.resolve(/* turbopackIgnore: true */ konfig) : path.join(/* turbopackIgnore: true */ process.cwd(), ".raum-unterlagen");
  return path.join(/* turbopackIgnore: true */ basis, ".kanaele");
}

function ordner(kanalId) {
  if (!/^kanal-[a-f0-9]{16}$/.test(String(kanalId))) throw fehler("Kanal nicht gefunden.", 404);
  return path.join(/* turbopackIgnore: true */ wurzel(), kanalId);
}

function dateiPfad(kanalId, datei) {
  return path.join(/* turbopackIgnore: true */ ordner(kanalId), `${datei.id}.${datei.endung}`);
}

async function exklusiv(kanalId, arbeit) {
  const vorher = zustand.sperren.get(kanalId) || Promise.resolve();
  let fertig;
  const jetzt = new Promise((ok) => (fertig = ok));
  zustand.sperren.set(kanalId, jetzt);
  await vorher;
  try {
    return await arbeit();
  } finally {
    fertig();
    if (zustand.sperren.get(kanalId) === jetzt) zustand.sperren.delete(kanalId);
  }
}

async function indexLesen(kanalId) {
  let roh;
  try {
    roh = await fs.readFile(path.join(/* turbopackIgnore: true */ ordner(kanalId), "index.json"), "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
  return JSON.parse(roh).dateien;
}

async function indexSchreiben(kanalId, dateien) {
  const ziel = path.join(/* turbopackIgnore: true */ ordner(kanalId), "index.json");
  const tmp = `${ziel}.tmp`;
  await fs.writeFile(tmp, JSON.stringify({ dateien }), { mode: 0o600 });
  await fs.rename(tmp, ziel);
}

const summe = (dateien) => dateien.reduce((s, d) => s + (d.bytes || 0), 0);

async function belegtInsgesamt() {
  let gesamt = 0;
  for (const id of await kanalOrdner()) gesamt += summe(await indexLesen(id).catch(() => []));
  return gesamt;
}

export async function kanalOrdner() {
  try {
    const eintraege = await fs.readdir(wurzel(), { withFileTypes: true });
    return eintraege.filter((e) => e.isDirectory() && /^kanal-[a-f0-9]{16}$/.test(e.name)).map((e) => e.name);
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

// Direkt auf die Platte, nicht in den Speicher; bricht an der Grenze ab.
async function stromSpeichern(strom, ziel, grenze) {
  let bytes = 0;
  await pipeline(
    Readable.fromWeb(strom),
    async function* (quelle) {
      for await (const stueck of quelle) {
        bytes += stueck.length;
        if (bytes > grenze) throw fehler("Die Datei ist zu groß (höchstens 50 MB).", 413);
        yield stueck;
      }
    },
    createWriteStream(ziel, { flags: "wx", mode: 0o600 })
  );
  return bytes;
}

async function dateiKopf(pfad) {
  const griff = await fs.open(pfad, "r");
  try {
    const puffer = Buffer.alloc(1024);
    const { bytesRead } = await griff.read(puffer, 0, 1024, 0);
    return puffer.subarray(0, bytesRead);
  } finally {
    await griff.close();
  }
}

function platzPruefen(dateien, bytes = 0) {
  if (dateien.length >= MAX_DATEIEN) throw fehler("Hier sind schon so viele Dateien angekommen, dass nichts mehr hineinpasst.", 409);
  if (summe(dateien) + bytes >= MAX_KANAL) throw fehler("Der Platz für diesen Upload-Link ist voll.", 413);
}

// nochOffen() wird direkt vor dem Eintragen gefragt: Wird der Kanal während
// des Hochladens geschlossen oder gelöscht, kommt die Datei nicht mehr an.
export async function ablegen(kanalId, { name, von, strom, nochOffen = async () => true }) {
  if (!strom) throw fehler("Keine Datei.", 400);
  if (zustand.aktiv >= GLEICHZEITIG) throw fehler("Gerade laden viele gleichzeitig hoch. Bitte in einer Minute noch einmal versuchen.", 503);
  zustand.aktiv++;
  const ziel = ordner(kanalId);
  const id = crypto.randomBytes(12).toString("hex");
  const tmp = path.join(/* turbopackIgnore: true */ ziel, `${id}.tmp`);
  try {
    platzPruefen(await indexLesen(kanalId));
    if ((await belegtInsgesamt()) >= MAX_ALLE) throw fehler("Der Speicher ist gerade voll. Bitte Jill Hils Bescheid geben.", 507);
    await fs.mkdir(ziel, { recursive: true, mode: 0o700 });
    const bytes = await stromSpeichern(strom, tmp, MAX_BYTES);
    if (!bytes) throw fehler("Die Datei ist leer.", 400);
    const endung = typErkennen(await dateiKopf(tmp), name);
    if (!endung) throw fehler(`Dieses Format geht nicht. Möglich sind ${ERLAUBT_TEXT}.`, 415);

    return await exklusiv(kanalId, async () => {
      if (!(await nochOffen())) throw fehler("Dieser Upload-Link ist geschlossen.", 410);
      const dateien = await indexLesen(kanalId);
      platzPruefen(dateien, bytes);
      const datei = {
        id,
        name: freierName(sichererName(name, endung), dateien.map((d) => d.name)),
        von: kurzText(von, 60),
        endung,
        bytes,
        hochgeladenAm: new Date().toISOString(),
        gesehenAm: null,
      };
      await fs.rename(tmp, dateiPfad(kanalId, datei));
      await indexSchreiben(kanalId, [...dateien, datei]);
      return datei;
    });
  } finally {
    zustand.aktiv--;
    await fs.rm(tmp, { force: true }).catch(() => null);
  }
}

export async function dateienVon(kanalId) {
  return indexLesen(kanalId);
}

export async function dateiHolen(kanalId, id) {
  const datei = (await indexLesen(kanalId)).find((d) => d.id === id);
  if (!datei || !TYPEN[datei.endung]) throw fehler("Datei nicht gefunden.", 404);
  return { datei, typ: TYPEN[datei.endung], pfad: dateiPfad(kanalId, datei) };
}

export async function alsGesehen(kanalId, id) {
  return exklusiv(kanalId, async () => {
    const dateien = await indexLesen(kanalId);
    const datei = dateien.find((d) => d.id === id);
    if (!datei || datei.gesehenAm) return;
    datei.gesehenAm = new Date().toISOString();
    await indexSchreiben(kanalId, dateien);
  });
}

export async function dateiLoeschen(kanalId, id) {
  return exklusiv(kanalId, async () => {
    const dateien = await indexLesen(kanalId);
    const datei = dateien.find((d) => d.id === id);
    if (!datei) return false;
    await fs.rm(dateiPfad(kanalId, datei), { force: true });
    await indexSchreiben(kanalId, dateien.filter((d) => d.id !== id));
    return true;
  });
}

export async function ordnerLoeschen(kanalId) {
  return exklusiv(kanalId, () => fs.rm(ordner(kanalId), { recursive: true, force: true }));
}
