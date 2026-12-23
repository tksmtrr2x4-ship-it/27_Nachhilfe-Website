// Schutz der Schülerakte vor fremden Seiten (CSRF).
//
// Der Konto-Keks ist SameSite=Lax. Das hält andere Websites ab, nicht aber
// Nachbarn unter derselben Domain (z. B. meet.lernsprung-vs.de) – für den
// Browser sind sie „same-site“. Deshalb nimmt der Server verändernde Anfragen
// nur von der eigenen Adresse an. Aktuelle Browser sagen das selbst
// (Sec-Fetch-Site), bei älteren zählt der Origin-Kopf.
const LESEND = new Set(["GET", "HEAD", "OPTIONS"]);

export function fremdeHerkunft(method, headers) {
  if (LESEND.has(String(method).toUpperCase())) return false;
  const site = headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = headers.get("origin");
  if (!origin) return false; // kein Browser-Aufruf von einer Seite aus
  try {
    return new URL(origin).host !== headers.get("host");
  } catch {
    return true; // „null“ oder unlesbar
  }
}
