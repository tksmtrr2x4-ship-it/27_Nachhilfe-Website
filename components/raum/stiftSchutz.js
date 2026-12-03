// Handballen-Schutz der Tafel – ohne Browser, damit er sich testen lässt.
//
// Ein Browser sagt nicht, ob eine Berührung der Handballen ist. Darum gilt wie
// in Notiz-Apps: Solange der Stift schreibt, gerade geschrieben hat oder über
// dem Glas schwebt, zählt keine andere Berührung. Und zwei Auflagepunkte sind
// erst dann eine Zoom-Geste, wenn sie sich auch wie eine bewegen.

export const RUHE_MS = 500; // auf dem Blatt: so lange nach dem Stift zählt kein Finger
export const RUHE_LEISTE_MS = 250; // Knöpfe daneben: kürzer, damit sie flott bleiben
export const GESTE_AB_PX = 10;

export function beruehrungIgnorieren({ stiftUnten, letzterStift, jetzt, ruhe = RUHE_MS }) {
  return Boolean(stiftUnten) || jetzt - (letzterStift || 0) < ruhe;
}

// a, b: { x, y, startX, startY } – erst ab deutlicher Bewegung ist es Absicht.
export function istGeste(a, b, schwelle = GESTE_AB_PX) {
  const abstand = Math.hypot(a.x - b.x, a.y - b.y);
  const start = Math.hypot(a.startX - b.startX, a.startY - b.startY);
  const mitte = Math.hypot((a.x + b.x - a.startX - b.startX) / 2, (a.y + b.y - a.startY - b.startY) / 2);
  return Math.abs(abstand - start) >= schwelle || mitte >= schwelle;
}

// Der Stift zeichnet, obwohl kein Aufsetzen ankam (vom System verschluckt):
// dann mitten im Strich einsteigen statt nichts zu tun.
export function strichNachholen({ stiftUnten, hatStrich, druck, knoepfe }) {
  return !stiftUnten && !hatStrich && ((knoepfe & 1) === 1 || druck > 0);
}
