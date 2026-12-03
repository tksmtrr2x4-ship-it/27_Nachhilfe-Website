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
