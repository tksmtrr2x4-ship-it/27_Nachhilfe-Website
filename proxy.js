import { NextResponse } from "next/server";
import { GATE_COOKIE, doorCookieValid, gateActive } from "@/lib/auth/gate";
import { fremdeHerkunft } from "@/lib/auth/herkunft";

// Versteckte Tür zum Verwaltungsbereich.
//
// Ohne gültigen Tür-Keks antworten /admin und /api/admin mit „nicht gefunden"
// – für Bots und Suchmaschinen existiert der Bereich dann schlicht nicht.
// Ausgestellt wird der Keks von app/tor/[code]/route.js gegen einen
// Einladungslink (fünf Minuten, einmalig) oder den dauerhaften Code.
//
// Hier wird nur gerechnet, nicht nachgeschlagen: Der Keks trägt sein
// Ablaufdatum und dessen Signatur bei sich (lib/auth/gate.js). Der Proxy
// läuft vor jeder Anfrage und soll dafür keine Datenbank brauchen.
//
// Das ist bewusst nur Tarnung, kein Schutz: Wer hindurchkommt, steht vor der
// eigentlichen Anmeldung (Passkey, PIN, Bestätigungsmail – siehe lib/auth.js).
function notFound() {
  return new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

function handleGate(request) {
  if (!gateActive()) return null; // Tür nicht eingerichtet: alles wie bisher.
  const { pathname } = request.nextUrl;
  const guarded = pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin");
  if (!guarded) return null;
  return doorCookieValid(request.cookies.get(GATE_COOKIE)?.value) ? null : notFound();
}

// Erzeugt pro Request einen frischen Nonce und setzt ihn sowohl als Header
// fürs Next.js-Rendering (x-nonce, gelesen z.B. in app/layout.js) als auch
// im CSP-Header selbst. Next.js erkennt den Nonce im CSP-Header automatisch
// und wendet ihn auf seine eigenen internen Inline-Skripte an (siehe
// node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md).
//
// Seit dem 23.12.2026 erzwungen (vorher nur „Report-Only“, Befund S-05):
// Fremde Skripte führt der Browser nicht mehr aus. blob: ist nur für Bilder
// (Foto auf die Tafel) und Rahmen (PDF-Vorschau der Rechnungen) erlaubt, nicht
// für Skripte. Jede Seite muss dafür pro Anfrage gerendert werden.
//
// Kamera/Mikrofon sind seitenweit gesperrt – nur die Video-Unterricht-Seite
// (/meeting/*) darf sie nutzen, und zwar für die eigene Origin und das dort
// eingebettete Jitsi. Ohne diese Lockerung kann das iFrame trotz erteilter
// Browser-Berechtigung nicht auf Kamera/Mikro zugreifen.
const JITSI = "https://meet.lernsprung-vs.de";
const RESTRICTIVE_PERMISSIONS =
  "camera=(), microphone=(), geolocation=(), interest-cohort=(), browsing-topics=()";
const MEETING_PERMISSIONS = `camera=(self "${JITSI}"), microphone=(self "${JITSI}"), display-capture=(self "${JITSI}"), fullscreen=(self "${JITSI}"), geolocation=(), interest-cohort=(), browsing-topics=()`;

export function proxy(request) {
  const gated = handleGate(request);
  if (gated) return gated;

  const { pathname } = request.nextUrl;
  if (pathname === "/api/bookings" || pathname === "/api/konto" || pathname.startsWith("/api/konto/")) {
    if (fremdeHerkunft(request.method, request.headers)) {
      return NextResponse.json({ error: "Diese Anfrage kam nicht von der Website." }, { status: 403 });
    }
    return NextResponse.next();
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  // Kamera/Mikrofon: im Unterrichtsraum und im Kommunikations-Tool der
  // Verwaltung (dort öffnet Jill die Räume im selben Fenster).
  const isMeeting = request.nextUrl.pathname.startsWith("/meeting/") || request.nextUrl.pathname.startsWith("/admin/kommunikation");

  const cspHeader = `
    default-src 'self';
    script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""};
    style-src 'self' 'unsafe-inline';
    img-src 'self' data: blob:;
    font-src 'self';
    object-src 'none';
    base-uri 'self';
    form-action 'self';
    frame-ancestors 'self';
    frame-src 'self' blob: https://meet.lernsprung-vs.de;
    worker-src 'self';
    manifest-src 'self';
  `;
  const contentSecurityPolicyHeaderValue = cspHeader.replace(/\s{2,}/g, " ").trim();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicyHeaderValue);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", contentSecurityPolicyHeaderValue);
  response.headers.set(
    "Permissions-Policy",
    isMeeting ? MEETING_PERMISSIONS : RESTRICTIVE_PERMISSIONS
  );
  return response;
}

export const config = {
  matcher: [
    // Die Verwaltungs-Schnittstellen laufen sonst nicht durch den Proxy –
    // die Tür muss aber auch für sie gelten.
    "/api/admin/:path*",
    // Eigener Eintrag, damit die Tür auch bei Anfragen mit Prefetch-Kopf steht
    // (die allgemeine Regel unten lässt solche Anfragen aus).
    "/admin/:path*",
    // Schülerakte: verändernde Anfragen nur von der eigenen Adresse.
    "/api/konto/:path*",
    "/api/bookings",
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
