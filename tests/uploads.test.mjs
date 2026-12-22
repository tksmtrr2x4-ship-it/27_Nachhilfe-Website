import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), "uploads-test-"));
process.env.RAUM_DATEIEN_PATH = ROOT;
const r = await import("../lib/uploads/regeln.js");
const a = await import("../lib/uploads/ablage.js");
const unterlagen = await import("../lib/raum/unterlagen.js");
const { baueTodos } = await import("../lib/admin/cockpit.js");

const TAG = 864e5;
const strom = (inhalt) => new Blob([inhalt]).stream();
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
let n = 0;
const kanalId = () => `kanal-${String(++n).padStart(16, "0")}`;

test("Der Inhalt entscheidet über den Typ, nicht der Name", () => {
  assert.equal(r.typErkennen(Buffer.from("%PDF-1.7"), "x.exe"), "pdf");
  assert.equal(r.typErkennen(JPG, "Foto"), "jpg");
  assert.equal(r.typErkennen(Buffer.from("\0\0\0\x18ftypheic", "latin1"), "IMG.jpg"), "heic");
  assert.equal(r.typErkennen(Buffer.from("PK\x03\x04..."), "Aufsatz.docx"), "docx");
  assert.equal(r.typErkennen(Buffer.from("PK\x03\x04..."), "Archiv.zip"), null);
  assert.equal(r.typErkennen(Buffer.from("PK\x03\x04..."), "Makro.docm"), null);
  assert.equal(r.typErkennen(Buffer.from("<html><script>"), "Heft.pdf"), null);
  assert.equal(r.typErkennen(Buffer.from("<svg onload=x>"), "bild.svg"), null);
  assert.equal(r.typErkennen(Buffer.from("MZ\0\0"), "notiz.txt"), null);
  assert.equal(r.typErkennen(Buffer.from("Hallo"), "notiz.txt"), "txt");
});

test("Namen: kein Pfad, keine Tricks mit der Schreibrichtung, richtige Endung", () => {
  assert.equal(r.sichererName("../../etc/passwd", "pdf"), "passwd.pdf");
  assert.equal(r.sichererName("Heft\u202Egpj.exe", "pdf"), "Heftgpj.exe.pdf");
  assert.equal(r.sichererName("IMG_1.JPEG", "jpg"), "IMG_1.jpg");
  assert.equal(r.sichererName("IMG_1.jpg", "png"), "IMG_1.png");
  assert.equal(r.sichererName("", "jpg"), "Datei.jpg");
  assert.ok(r.sichererName("a".repeat(400) + ".pdf", "pdf").length <= 104);
  assert.equal(r.freierName("image.jpg", ["image.jpg", "image (2).jpg"]), "image (3).jpg");
});

test("Offen, geschlossen, abgelaufen und die Löschfrist", () => {
  const jetzt = Date.parse("2026-12-22T12:00:00Z");
  const k = { offenBis: r.offenBisAb(7, jetzt), geschlossenAt: null };
  assert.equal(r.istOffen(k, jetzt), true);
  assert.equal(r.istOffen(k, jetzt + 8 * TAG), false);
  assert.equal(r.istOffen({ ...k, geschlossenAt: new Date(jetzt).toISOString() }, jetzt), false);
  assert.equal(r.istOffen(null), false);
  assert.equal(r.loeschenAb(k), jetzt + 37 * TAG);
  assert.equal(r.loeschenAb({ ...k, geschlossenAt: new Date(jetzt + TAG).toISOString() }), jetzt + 31 * TAG);
  assert.equal(r.laufzeitTage(99999), 7);
});

test("Ablegen, ansehen, löschen", async () => {
  const id = kanalId();
  const eins = await a.ablegen(id, { name: "image.jpg", von: "Mia", strom: strom(JPG) });
  await a.ablegen(id, { name: "image.jpg", strom: strom(JPG) });
  const liste = await a.dateienVon(id);
  assert.deepEqual(liste.map((d) => d.name), ["image.jpg", "image (2).jpg"]);
  assert.equal(liste[0].von, "Mia");

  const { pfad, typ } = await a.dateiHolen(id, eins.id);
  assert.equal(typ, "image/jpeg");
  assert.deepEqual(await fs.readFile(pfad), JPG);
  await a.alsGesehen(id, eins.id);
  assert.ok((await a.dateienVon(id))[0].gesehenAm);

  assert.equal(await a.dateiLoeschen(id, eins.id), true);
  await assert.rejects(a.dateiHolen(id, eins.id), /nicht gefunden/);
  await assert.rejects(fs.stat(pfad));
});

test("Gleichzeitige Abgaben gehen nicht verloren", async () => {
  const id = kanalId();
  await Promise.all(Array.from({ length: 10 }, () => a.ablegen(id, { name: "Seite.jpg", strom: strom(JPG) })));
  const namen = (await a.dateienVon(id)).map((d) => d.name);
  assert.equal(new Set(namen).size, 10);
});

test("Abgewiesenes hinterlässt keine Reste", async () => {
  const id = kanalId();
  await assert.rejects(a.ablegen(id, { name: "virus.exe", strom: strom("MZ\0") }), { status: 415 });
  await assert.rejects(a.ablegen(id, { name: "leer.pdf", strom: strom("") }), { status: 400 });
  await assert.rejects(a.ablegen(id, { name: "spät.jpg", strom: strom(JPG), nochOffen: async () => false }), { status: 410 });
  const stueck = new Uint8Array(1024 * 1024);
  let gesendet = 0;
  const riesig = new ReadableStream({ pull: (c) => (gesendet++ < 60 ? c.enqueue(stueck) : c.close()) });
  await assert.rejects(a.ablegen(id, { name: "riesig.pdf", strom: riesig }), { status: 413 });
  assert.deepEqual(await fs.readdir(path.join(ROOT, ".kanaele", id)), []);
});

test("Fremde Kanal-IDs kommen nicht aus dem Ordner heraus", async () => {
  await assert.rejects(a.dateienVon("../../etc"), /nicht gefunden/);
  await assert.rejects(a.dateiHolen(kanalId(), "../index"), /nicht gefunden/);
});

test("Das Aufräumen des Unterrichtsraums lässt die Kanäle in Ruhe", async () => {
  const id = kanalId();
  await a.ablegen(id, { name: "Heft.jpg", strom: strom(JPG) });
  await unterlagen.aufraeumen(async () => null);
  assert.equal((await a.dateienVon(id)).length, 1);
  await a.ordnerLoeschen(id);
  assert.equal((await a.kanalOrdner()).includes(id), false);
});

test("Neue Dateien stehen als Punkt auf der Übersicht", () => {
  const basis = { stunden: [], invoices: [], heute: "2026-12-22", todos: [] };
  assert.equal(baueTodos(basis).abgeleitet.length, 0);
  assert.equal(baueTodos({ ...basis, uploads: 1 }).abgeleitet[0].text, "1 neue Datei ansehen");
});

test.after(() => fs.rm(ROOT, { recursive: true, force: true }));
