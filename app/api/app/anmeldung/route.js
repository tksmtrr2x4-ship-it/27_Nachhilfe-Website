import { redeemAppCode } from "@/lib/auth/appCodes";
import { doorCookie, doorCookieValue, gateActive } from "@/lib/auth/gate";
import { APP_SESSION_DAYS } from "@/lib/auth/sessions";

// Die Apple-App tauscht ihren Einmal-Code gegen eine Sitzung. Liegt bewusst
// nicht unter /api/admin: Den Tür-Keks bekommt die App erst hier. Ohne
// gültigen Code gibt es nur „nicht gefunden“.
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const token = await redeemAppCode({
    code: body.code,
    geheimnis: body.geheimnis,
    device: request.headers.get("user-agent") || "",
  });
  if (!token) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const antwort = Response.json({ token, stunden: APP_SESSION_DAYS * 24, tage: APP_SESSION_DAYS }, { headers: { "Cache-Control": "no-store" } });
  if (gateActive()) antwort.headers.append("Set-Cookie", doorCookie(doorCookieValue()));
  return antwort;
}
