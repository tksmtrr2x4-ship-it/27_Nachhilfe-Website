// Weihnachtspause 2026/27: vom 24. Dezember bis einschließlich 6. Januar.
// Das Fenster auf der Startseite (components/Weihnachtspause.js) erscheint und
// verschwindet nach diesen Zeitpunkten von selbst – feste Ortszeit (+01:00),
// weil der Server in UTC läuft.
export const PAUSE_BEGINN = new Date("2026-12-24T00:00:00+01:00");
export const PAUSE_ENDE = new Date("2027-01-07T00:00:00+01:00");

// Merkt sich nur, dass das Fenster geschlossen wurde. Gesetzt erst beim
// Schließen, läuft mit der Pause ab (docs/cookies.md, Datenschutz Abschnitt 7).
export const PAUSE_COOKIE = "lernsprung_pause";

export function pauseAktiv(jetzt = new Date()) {
  return jetzt >= PAUSE_BEGINN && jetzt < PAUSE_ENDE;
}

export function pauseCookie({ sicher = true } = {}) {
  return `${PAUSE_COOKIE}=1; Path=/; Expires=${PAUSE_ENDE.toUTCString()}; SameSite=Lax${sicher ? "; Secure" : ""}`;
}
