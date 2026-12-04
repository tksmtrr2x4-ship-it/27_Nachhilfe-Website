import crypto from "crypto";

// Vermittlung im Unterrichtsraum: Wer ist im Raum, und Nachrichten für den
// Verbindungsaufbau (WebRTC-Angebot/-Antwort, ICE-Kandidaten) von einem zum
// anderen. Bild, Ton und Tafel laufen danach direkt zwischen den Geräten –
// hier kommt davon nichts vorbei.
//
// Bewusst im Arbeitsspeicher: Die Website läuft als ein einziger Prozess
// (pm2, fork). Läuft sie einmal mit mehreren, braucht es hier einen
// gemeinsamen Kanal.
//
// Plätze: Der Gast hat einen Platz, Jill (Host) zwei – z. B. Mac mit Kamera
// und iPad als Tafel. Jedes Gerät (Tab) hat eine eigene Kennung (geraet):
// Lädt ein Gerät neu, löst die neue Verbindung nur seine eigene alte ab. Ein
// zweiter Gast bzw. ein drittes Host-Gerät verdrängt das jeweils älteste.

const hub = (globalThis.__lernsprungRaum ??= new Map());

function raum(token) {
  if (!hub.has(token)) hub.set(token, new Map());
  return hub.get(token);
}

function andere(token, id) {
  return [...raum(token).values()].filter((t) => t.id !== id);
}

// Jill hat drei Plätze (z. B. Mac, iPad und ein zweites Fenster). Mit zwei
// Plätzen haben sich ihre Geräte am 4.12.2026 gegenseitig hinausgeworfen.
export const PLAETZE = { host: 3, gast: 1 };

// Reißt der Ereigniskanal kurz ab (WLAN, Mobilfunk, iCloud Private Relay),
// behält das Gerät so lange seinen Platz. Die anderen merken davon nichts –
// Bild, Ton und Tafel laufen ohnehin direkt weiter. Was in der Zeit für das
// Gerät ankommt, wird aufgehoben und beim Wiederverbinden nachgeliefert.
export const NACHFRIST_MS = 20000;
const PUFFER_MAX = 400;

function zustellen(t, ereignis, daten) {
  if (t.getrennt) {
    if (t.puffer.length < PUFFER_MAX) t.puffer.push([ereignis, daten]);
    return;
  }
  t.senden(ereignis, daten);
}

function entfernen(r, token, t, ersetzt) {
  clearTimeout(t.timer);
  if (ersetzt && !t.getrennt) t.senden("ersetzt", {});
  t.schliessen();
  r.delete(t.id);
  for (const o of r.values()) zustellen(o, "verlassen", { id: t.id, rolle: t.rolle });
}

// wunschId: Kennung aus der vorigen Verbindung desselben Geräts. Passt sie,
// geht es mit derselben Kennung weiter (keine neue Aushandlung bei den anderen).
export function betreten(token, rolle, senden, schliessen, geraet = "", wunschId = "") {
  const r = raum(token);
  const alt = wunschId ? r.get(wunschId) : null;
  if (alt && geraet && alt.geraet === geraet && alt.rolle === rolle) {
    clearTimeout(alt.timer);
    const alterKanal = alt.getrennt ? null : alt.schliessen;
    const puffer = alt.puffer || [];
    Object.assign(alt, { senden, schliessen, getrennt: null, puffer: [], timer: null });
    try {
      alterKanal?.();
    } catch {
      // schon zu
    }
    senden("hallo", { id: alt.id, rolle, weiter: true, anwesend: andere(token, alt.id).map((t) => ({ id: t.id, rolle: t.rolle })) });
    for (const [e, d] of puffer) senden(e, d);
    return alt.id;
  }
  // dasselbe Gerät (neu geladen): alte Verbindung still ablösen
  for (const t of [...r.values()]) if (geraet && t.geraet === geraet) entfernen(r, token, t, false);
  // zu viele derselben Rolle: zuerst getrennte, dann die ältesten verdrängen
  const gleiche = [...r.values()].filter((t) => t.rolle === rolle).sort((x, y) => Boolean(y.getrennt) - Boolean(x.getrennt));
  while (gleiche.length >= (PLAETZE[rolle] || 1)) entfernen(r, token, gleiche.shift(), true);
  const id = crypto.randomUUID();
  r.set(id, { id, rolle, geraet, senden, schliessen, getrennt: null, puffer: [], timer: null });
  senden("hallo", { id, rolle, anwesend: andere(token, id).map((t) => ({ id: t.id, rolle: t.rolle })) });
  for (const t of andere(token, id)) zustellen(t, "beigetreten", { id, rolle });
  return id;
}

export function verlassen(token, id) {
  const r = hub.get(token);
  if (!r?.has(id)) return;
  const { rolle, timer } = r.get(id);
  clearTimeout(timer);
  r.delete(id);
  for (const t of r.values()) zustellen(t, "verlassen", { id, rolle });
  if (r.size === 0) hub.delete(token);
}

// Kanal abgerissen: Platz noch NACHFRIST_MS halten. senden: nur die
// Verbindung, die gerade gilt, darf das auslösen.
function trennen(token, id, senden, danach) {
  const t = hub.get(token)?.get(id);
  if (!t || t.senden !== senden || t.getrennt) return;
  t.getrennt = Date.now();
  t.puffer = [];
  t.timer = setTimeout(() => {
    if (hub.get(token)?.get(id) !== t || !t.getrennt) return;
    verlassen(token, id);
    danach?.();
  }, NACHFRIST_MS);
  t.timer.unref?.();
}

export function istImRaum(token, id, rolle) {
  return hub.get(token)?.get(id)?.rolle === rolle;
}

// Nachricht an einen bestimmten anderen im Raum (an) – ohne an an alle.
export function weiterleiten(token, vonId, nachricht, an) {
  const ziel = andere(token, vonId).filter((t) => !an || t.id === an);
  for (const t of ziel) zustellen(t, "signal", { von: vonId, ...nachricht });
  return ziel.length;
}

export function anwesende(token) {
  return [...(hub.get(token)?.values() || [])].map((t) => t.rolle);
}

// Ereignis an alle im Raum (z. B. „Unterlagen geändert“), optional nur an
// eine Rolle.
export function anAlle(token, ereignis, daten = {}, { rolle } = {}) {
  for (const t of hub.get(token)?.values() || []) if (!rolle || t.rolle === rolle) zustellen(t, ereignis, daten);
}

// Raum geschlossen: allen Bescheid geben und die Kanäle beenden.
export function raumBeenden(token, daten = {}) {
  const r = hub.get(token);
  if (!r) return;
  for (const t of [...r.values()]) {
    clearTimeout(t.timer);
    if (!t.getrennt) t.senden("geschlossen", daten);
    t.schliessen();
  }
  hub.delete(token);
}

// ---------- Vorraum und Einlass ----------
// Ohne Jill (Host) kommt niemand in den Raum: Gäste warten im Vorraum. Ist
// Jill da, kommen sie je nach Einstellung des Raums direkt hinein
// ("direkt") oder klopfen an und warten, bis Jill sie einlässt ("anfrage").
// Wer schon im Raum ist, bleibt drin, auch wenn Jill kurz geht.

const vorraeume = (globalThis.__lernsprungVorraum ??= new Map()); // token → Map(id → Wartender)
const einlassModi = (globalThis.__lernsprungEinlass ??= new Map()); // token → "direkt" | "anfrage"

function vorraum(token) {
  if (!vorraeume.has(token)) vorraeume.set(token, new Map());
  return vorraeume.get(token);
}

export function hostDa(token) {
  return [...(hub.get(token)?.values() || [])].some((t) => t.rolle === "host");
}

function wartendeListe(token) {
  return [...(vorraeume.get(token)?.values() || [])].map((w) => ({ id: w.id, name: w.name, seit: w.seit }));
}

// Jill (alle Host-Geräte) über die Wartenden informieren.
function hostsInformieren(token) {
  const liste = wartendeListe(token);
  for (const t of hub.get(token)?.values() || []) if (t.rolle === "host") zustellen(t, "anklopfen", { wartend: liste });
}

function hereinlassen(token, w) {
  vorraeume.get(token)?.delete(w.id);
  if (vorraeume.get(token)?.size === 0) vorraeume.delete(token);
  w.senden("eingelassen", {});
  w.id = betreten(token, "gast", w.senden, w.schliessen, w.geraet);
  w.drin = true;
  hostsInformieren(token);
}

// Was mit Wartenden geschieht, wenn Jill kommt oder die Einstellung ändert.
function vorraumPruefen(token) {
  if (!hostDa(token)) return;
  if ((einlassModi.get(token) || "direkt") === "direkt") {
    for (const w of [...(vorraeume.get(token)?.values() || [])]) hereinlassen(token, w);
  }
  hostsInformieren(token);
}

// Anmelden über den Ereigniskanal. Gäste landen ggf. im Vorraum; gibt ein
// Objekt zurück, dessen id sich beim Einlassen ändert (für verlassen()).
export function anmelden(token, rolle, senden, schliessen, geraet = "", { einlass = "direkt", name = "", wunschId = "" } = {}) {
  einlassModi.set(token, einlass === "anfrage" ? "anfrage" : "direkt");
  if (rolle === "host") {
    const id = betreten(token, rolle, senden, schliessen, geraet, wunschId);
    vorraumPruefen(token);
    return { id, drin: true, senden };
  }
  // Gast war schon im Raum und ist nur kurz weg gewesen: gleich wieder hinein.
  const alt = wunschId ? hub.get(token)?.get(wunschId) : null;
  if (alt && geraet && alt.geraet === geraet && alt.rolle === rolle) {
    return { id: betreten(token, rolle, senden, schliessen, geraet, wunschId), rolle, geraet, senden, schliessen, drin: true };
  }
  // Gast desselben Geräts wartet schon: alten Eintrag ersetzen
  for (const w of [...(vorraeume.get(token)?.values() || [])]) if (geraet && w.geraet === geraet) vorraum(token).delete(w.id);
  const w = { id: crypto.randomUUID(), rolle, name, geraet, senden, schliessen, seit: Date.now(), drin: false };
  if (hostDa(token) && einlassModi.get(token) === "direkt") {
    w.id = betreten(token, rolle, senden, schliessen, geraet);
    w.drin = true;
    return w;
  }
  vorraum(token).set(w.id, w);
  senden("vorraum", { grund: hostDa(token) ? "anfrage" : "host-fehlt" });
  hostsInformieren(token);
  return w;
}

// sofort: bewusst gegangen (Knopf „Verlassen“) – ohne Nachfrist.
export function abmelden(token, eintrag, { sofort = false } = {}) {
  if (!eintrag) return;
  if (eintrag.drin) {
    // Jill weg: Wartende erfahren, dass sie weiter warten müssen
    const pruefen = () => {
      if (!hostDa(token)) for (const w of vorraeume.get(token)?.values() || []) w.senden("vorraum", { grund: "host-fehlt" });
    };
    if (sofort) {
      verlassen(token, eintrag.id);
      pruefen();
    } else trennen(token, eintrag.id, eintrag.senden, pruefen);
    return;
  }
  vorraeume.get(token)?.delete(eintrag.id);
  if (vorraeume.get(token)?.size === 0) vorraeume.delete(token);
  hostsInformieren(token);
}

// Jill entscheidet über eine Anfrage.
export function entscheiden(token, id, zulassen) {
  const w = vorraeume.get(token)?.get(id);
  if (!w) return false;
  if (zulassen) hereinlassen(token, w);
  else {
    vorraeume.get(token).delete(id);
    w.senden("abgelehnt", {});
    w.schliessen();
    hostsInformieren(token);
  }
  return true;
}

export function einlassSetzen(token, modus) {
  einlassModi.set(token, modus === "anfrage" ? "anfrage" : "direkt");
  vorraumPruefen(token);
}

// Für die Übersicht in der Verwaltung.
export function zustandVon(token) {
  const drin = [...(hub.get(token)?.values() || [])];
  return {
    hostDa: drin.some((t) => t.rolle === "host"),
    gastDa: drin.some((t) => t.rolle === "gast"),
    wartend: wartendeListe(token),
  };
}

// Gerät verlässt den Raum bewusst: die anderen sofort informieren.
export function gehen(token, id, rolle) {
  if (!istImRaum(token, id, rolle)) return false;
  verlassen(token, id);
  if (!hostDa(token)) for (const w of vorraeume.get(token)?.values() || []) w.senden("vorraum", { grund: "host-fehlt" });
  return true;
}
