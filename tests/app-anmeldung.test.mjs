import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { AUFGABE_FORM, redeemAppCode } from "@/lib/auth/appCodes";
import { anApp, inApp } from "@/lib/admin/app";

test("App-Anmeldung: Aufgabe ist ein SHA-256 in base64url", () => {
  const g = crypto.randomBytes(32).toString("base64url");
  assert.ok(AUFGABE_FORM.test(crypto.createHash("sha256").update(g).digest("base64url")));
  for (const falsch of ["", "kurz", "x".repeat(44), "a".repeat(42) + "/", "../" + "a".repeat(40)]) assert.equal(AUFGABE_FORM.test(falsch), false);
});

test("App-Anmeldung: unbrauchbare Eingaben kommen gar nicht bis zur Datenbank", async () => {
  assert.equal(await redeemAppCode({ code: { $ne: 1 }, geheimnis: "a".repeat(43) }), null);
  assert.equal(await redeemAppCode({ code: "a".repeat(43), geheimnis: "kurz" }), null);
  assert.equal(await redeemAppCode({}), null);
});

test("Außerhalb der App tut die Brücke nichts", () => {
  assert.equal(inApp(), false);
  assert.equal(anApp({ art: "ort" }), false);
});

test("App-Sitzung: verlängert sich bei Nutzung, Browser-Sitzung nicht", async () => {
  const { neuesEnde, APP_SESSION_DAYS } = await import("@/lib/auth/sessions");
  const jetzt = Date.parse("2026-12-05T10:00:00Z");
  const tag = 24 * 3600 * 1000;
  assert.equal(neuesEnde({ expiresAt: new Date(jetzt + 3600e3) }, jetzt), null);
  const app = { gleitendTage: APP_SESSION_DAYS, expiresAt: new Date(jetzt + 2 * tag) };
  assert.equal(neuesEnde(app, jetzt).getTime(), jetzt + APP_SESSION_DAYS * tag);
  // eben erst verlängert: nicht bei jeder Anfrage schreiben
  assert.equal(neuesEnde({ ...app, expiresAt: new Date(jetzt + APP_SESSION_DAYS * tag - 60e3) }, jetzt), null);
});
