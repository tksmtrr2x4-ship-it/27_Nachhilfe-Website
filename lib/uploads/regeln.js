// Upload-Kanal: Regeln ohne Datenbank und ohne Dateisystem – gemeinsam
// genutzt von Server, öffentlicher Seite und Verwaltung.
//
// Ein Kanal ist ein Link, den Jill selbst öffnet und schließt. Wer ihn hat,
// kann ohne Anmeldung Dateien abgeben (Heftaufschrieb, Arbeitsblatt), sieht
// aber nie, was andere abgegeben haben.

const MB = 1024 * 1024;

export const MAX_BYTES = 50 * MB;
export const MAX_KANAL = 500 * MB;
export const MAX_DATEIEN = 100;
// Alle Kanäle zusammen – ein öffentlicher Link darf die Platte nicht füllen.
export const MAX_ALLE = 5 * 1024 * MB;
// So lange bleiben die Dateien, nachdem der Kanal zu ist.
export const TAGE_NACH_ENDE = 30;

export const LAUFZEITEN = [
  [1, "1 Tag"],
  [7, "7 Tage"],
  [30, "30 Tage"],
  [90, "90 Tage"],
];

const TAG = 864e5;

// Endung → MIME-Typ. Bewusst nichts, was ein Browser als Seite ausführt
// (kein HTML, kein SVG) und keine Office-Formate mit Makros.
export const TYPEN = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  odt: "application/vnd.oasis.opendocument.text",
  odp: "application/vnd.oasis.opendocument.presentation",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  txt: "text/plain; charset=utf-8",
};

const GEZIPPT = ["docx", "pptx", "xlsx", "odt", "odp", "ods"];
const GLEICH = { jpeg: "jpg", heif: "heic" };

// Diese Typen zeigt der Browser selbst an, der Rest wird heruntergeladen.
export const ANSEHBAR = ["pdf", "jpg", "png", "webp", "gif", "txt"];

// „image/*“ statt einzelner Bildtypen: Damit wandelt das iPhone HEIC-Fotos
// beim Auswählen selbst in JPG um.
export const ANNEHMEN = "image/*,.pdf,.docx,.pptx,.xlsx,.odt,.odp,.ods,.txt,application/pdf";

export const ERLAUBT_TEXT = "PDF, Fotos (JPG, PNG, HEIC), Word, PowerPoint, Excel, OpenOffice und Textdateien";

export function endungVon(name) {
  const m = String(name || "").toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  const e = m ? m[1] : "";
  return GLEICH[e] || e;
}

// Was ist es wirklich? Entscheidend ist der Inhalt, nicht der Name: Bilder und
// PDFs werden an ihren ersten Bytes erkannt und bekommen die passende Endung.
// Office-Dateien sind ZIP-Archive, dort zählt zusätzlich die Endung.
// Rückgabe: Endung aus TYPEN oder null.
export function typErkennen(kopf, name) {
  const b = Buffer.from(kopf);
  const text = (von, bis) => b.subarray(von, bis).toString("latin1");
  if (b.subarray(0, 1024).includes("%PDF-")) return "pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "webp";
  if (/^GIF8[79]a/.test(text(0, 6))) return "gif";
  if (text(4, 8) === "ftyp" && /^(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(text(8, 12))) return "heic";
  const endung = endungVon(name);
  if (text(0, 4) === "PK\x03\x04") return GEZIPPT.includes(endung) ? endung : null;
  if (endung === "txt" && !b.includes(0)) return "txt";
  return null;
}

// Anzeigename: ohne Pfad und Steuerzeichen (auch keine, die die Schreibrichtung
// umdrehen und so eine Endung vortäuschen), mit der erkannten Endung.
export function sichererName(name, endung) {
  const roh = String(name || "")
    .split(/[\\/]/)
    .pop()
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff"<>|*?:]/g, "")
    .trim();
  const passt = endungVon(roh) in TYPEN; // „IMG.jpg“, das ein PNG ist → „IMG.png“
  const stamm = (passt ? roh.replace(/\.[a-z0-9]{1,5}$/i, "") : roh).replace(/^\.+/, "").trim().slice(0, 100).trim() || "Datei";
  return `${stamm}.${endung}`;
}

// iPhone-Fotos heißen alle „image.jpg“ – gleiche Namen durchnummerieren.
export function freierName(name, vorhandene) {
  const namen = new Set(vorhandene);
  if (!namen.has(name)) return name;
  const punkt = name.lastIndexOf(".");
  for (let n = 2; ; n++) {
    const neu = `${name.slice(0, punkt)} (${n})${name.slice(punkt)}`;
    if (!namen.has(neu)) return neu;
  }
}

export function kurzText(wert, max) {
  return String(wert || "")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function laufzeitTage(wert) {
  const n = Number(wert);
  return LAUFZEITEN.some(([t]) => t === n) ? n : 7;
}

export function offenBisAb(tage, jetzt = Date.now()) {
  return new Date(jetzt + laufzeitTage(tage) * TAG).toISOString();
}

export function istOffen(kanal, jetzt = Date.now()) {
  return Boolean(kanal) && !kanal.geschlossenAt && Date.parse(kanal.offenBis) > jetzt;
}

// Wann Kanal und Dateien verschwinden (ms): 30 Tage nach dem Schließen bzw.
// nach dem Ablauf, je nachdem, was früher war.
export function loeschenAb(kanal) {
  const enden = [Date.parse(kanal.offenBis), Date.parse(kanal.geschlossenAt || "")].filter(Number.isFinite);
  return (enden.length ? Math.min(...enden) : Date.parse(kanal.erstelltAm) || 0) + TAGE_NACH_ENDE * TAG;
}

// „23. Dezember, 14:30 Uhr“ bzw. nur der Tag – immer in deutscher Zeit.
export function zeitText(iso, { uhrzeit = false } = {}) {
  const d = new Date(iso);
  const tag = d.toLocaleDateString("de-DE", { day: "numeric", month: "long", timeZone: "Europe/Berlin" });
  if (!uhrzeit) return tag;
  return `${tag}, ${d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" })} Uhr`;
}

export function groesse(bytes) {
  if (!bytes) return "0 KB";
  if (bytes < MB) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / MB).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
}
