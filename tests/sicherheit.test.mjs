import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fremdeHerkunft } from "../lib/auth/herkunft.js";
import { findByCredentialId, takeChallenge } from "../lib/auth/passkeys.js";
import { getOffer } from "../lib/db.js";
import { csvCell } from "../lib/csv.js";

const kopf = (o) => new Headers(o);

test("Verändernde Anfragen an die Schülerakte nur von der eigenen Adresse", () => {
  assert.equal(fremdeHerkunft("POST", kopf({ "sec-fetch-site": "same-origin" })), false);
  assert.equal(fremdeHerkunft("POST", kopf({ "sec-fetch-site": "same-site" })), true, "Nachbar-Domain wie meet.");
  assert.equal(fremdeHerkunft("DELETE", kopf({ "sec-fetch-site": "cross-site" })), true);
  assert.equal(fremdeHerkunft("GET", kopf({ "sec-fetch-site": "cross-site" })), false, "Lesen bleibt möglich");
  const host = "www.lernsprung-vs.de";
  assert.equal(fremdeHerkunft("POST", kopf({ host, origin: `https://${host}` })), false);
  assert.equal(fremdeHerkunft("POST", kopf({ host, origin: "https://meet.lernsprung-vs.de" })), true);
  assert.equal(fremdeHerkunft("POST", kopf({ host, origin: "null" })), true);
  assert.equal(fremdeHerkunft("POST", kopf({ host })), false, "ohne Browser gibt es keinen fremden Keks");
});

test("Objekte statt Kennungen erreichen die Datenbank nicht", async () => {
  // Ohne Datenbankverbindung: Käme die Abfrage durch, würfe sie hier.
  for (const boese of [{ $ne: null }, ["x"], 5, "", null, undefined]) {
    assert.equal(await getOffer(boese), null);
    assert.equal(await takeChallenge(boese, "authentication"), null);
    assert.equal(await findByCredentialId(boese), null);
  }
});

test("CSV-Zellen starten keine Formel, auch nicht nach Tab oder Umbruch", () => {
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell("\t=1+1"), "'\t=1+1");
  assert.equal(csvCell("Anna"), "Anna");
});

test("Die Content-Security-Policy wird erzwungen und erlaubt keine fremden Skripte", () => {
  const proxy = fs.readFileSync(new URL("../proxy.js", import.meta.url), "utf8");
  assert.ok(!/headers\.set\(\s*"Content-Security-Policy-Report-Only"/i.test(proxy));
  assert.match(proxy, /response\.headers\.set\("Content-Security-Policy"/);
  const skripte = proxy.match(/script-src ([^;]+);/)[1];
  assert.ok(!/unsafe-inline|https?:|blob:|data:|\*/.test(skripte), skripte);
});
