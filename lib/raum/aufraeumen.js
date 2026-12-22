import { sichtFuerId } from "@/lib/raum/raeume";
import { aufraeumen } from "@/lib/raum/unterlagen";
import { kanaeleAufraeumen } from "@/lib/uploads/kanaele";

// Sicherheitsnetz für Unterlagen, deren Raum nie geschlossen wurde (Regeln in
// lib/raum/unterlagen.js): stündlich aus instrumentation.js und zusätzlich
// höchstens einmal je Stunde, wenn jemand Unterlagen abruft.

const STUNDE = 3600 * 1000;
const zustand = (globalThis.__lernsprungUnterlagenAufraeumen ??= { zuletzt: 0, timer: null });

export async function jetztAufraeumen() {
  zustand.zuletzt = Date.now();
  try {
    const n = await aufraeumen(sichtFuerId);
    if (n) console.log(`[raum] ${n} abgelaufene Unterlagen-Ordner gelöscht`);
  } catch (err) {
    console.error("[raum] Aufräumen der Unterlagen fehlgeschlagen:", err?.message);
  }
  // Abgelaufene Upload-Kanäle samt Dateien (lib/uploads/kanaele.js).
  try {
    const n = await kanaeleAufraeumen();
    if (n) console.log(`[uploads] ${n} abgelaufene Upload-Kanäle gelöscht`);
  } catch (err) {
    console.error("[uploads] Aufräumen fehlgeschlagen:", err?.message);
  }
}

export function aufraeumenBald() {
  if (Date.now() - zustand.zuletzt < STUNDE) return;
  jetztAufraeumen();
}

export function starteAufraeumen() {
  if (zustand.timer) return;
  zustand.timer = setInterval(jetztAufraeumen, STUNDE);
  zustand.timer.unref?.();
  setTimeout(jetztAufraeumen, 60 * 1000).unref?.();
}
