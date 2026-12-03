import { isAdminAuthorized, forbiddenResponse } from "@/lib/auth";
import { AUFGABE_FORM, createAppCode } from "@/lib/auth/appCodes";

// Einmal-Code für die Apple-App (lib/auth/appCodes.js).
export async function POST(request) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const body = await request.json().catch(() => ({}));
  if (!AUFGABE_FORM.test(String(body.aufgabe || ""))) return Response.json({ error: "Ungültige Anfrage." }, { status: 400 });
  return Response.json({ code: await createAppCode(body.aufgabe) }, { headers: { "Cache-Control": "no-store" } });
}
