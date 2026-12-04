import crypto from "crypto";
import { getDb } from "@/lib/mongo";
import { APP_SESSION_DAYS, createSession } from "@/lib/auth/sessions";

// Anmeldung der Apple-App (Mac, iPad, iPhone).
//
// Passkeys gehören in den Browser: Die App öffnet deshalb die normale Anmeldung
// in Safari (ASWebAuthenticationSession). Danach bekommt sie keinen fertigen
// Schlüssel über die Adresse, sondern nur einen Einmal-Code:
//   1. Die App würfelt ein Geheimnis und schickt dessen SHA-256 („aufgabe“) mit.
//   2. Die angemeldete Seite holt dazu einen Code (zwei Minuten, einmalig).
//   3. Die App tauscht Code + Geheimnis gegen eine App-Sitzung (30 Tage, verlängert
//      sich bei Nutzung – lib/auth/sessions.js).
// Wer nur den Code abfängt, kann ohne das Geheimnis nichts damit anfangen
// (PKCE, RFC 7636). Gespeichert wird vom Code nur der SHA-256.

const COLLECTION = "admin_app_codes";
export const APP_CODE_MINUTES = 2;
export const AUFGABE_FORM = /^[A-Za-z0-9_-]{43}$/;

function sha(wert, form = "hex") {
  return crypto.createHash("sha256").update(String(wert || ""), "utf8").digest(form);
}

async function codesCol() {
  const col = (await getDb()).collection(COLLECTION);
  await col.createIndex({ codeHash: 1 }, { unique: true });
  await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return col;
}

export async function createAppCode(aufgabe) {
  const col = await codesCol();
  const code = crypto.randomBytes(32).toString("base64url");
  await col.insertOne({
    _id: crypto.randomUUID(),
    codeHash: sha(code),
    aufgabe,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + APP_CODE_MINUTES * 60 * 1000),
  });
  return code;
}

// Liefert ein Sitzungs-Kennwort oder null. Der Code ist danach verbraucht –
// auch wenn das Geheimnis nicht passt.
export async function redeemAppCode({ code, geheimnis, device }) {
  if (!AUFGABE_FORM.test(String(code || "")) || !/^[A-Za-z0-9_-]{43,128}$/.test(String(geheimnis || ""))) return null;
  const doc = await (await codesCol()).findOneAndDelete({ codeHash: sha(code) });
  if (!doc || new Date(doc.expiresAt).getTime() <= Date.now()) return null;
  const a = Buffer.from(sha(geheimnis, "base64url"));
  const b = Buffer.from(String(doc.aufgabe));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return createSession({ device, gleitendTage: APP_SESSION_DAYS });
}
