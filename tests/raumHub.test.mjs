import { test } from "node:test";
import assert from "node:assert/strict";
import { NACHFRIST_MS, PLAETZE, abmelden, anmelden, gehen, istImRaum, weiterleiten, zustandVon } from "@/lib/raum/hub";

function geraet(name) {
  const g = { name, ereignisse: [], zu: false };
  g.senden = (e, d) => g.ereignisse.push([e, d]);
  g.schliessen = () => {
    g.zu = true;
  };
  g.letztes = (e) => g.ereignisse.filter(([x]) => x === e).at(-1)?.[1];
  g.anzahl = (e) => g.ereignisse.filter(([x]) => x === e).length;
  return g;
}
const rein = (token, rolle, g, geraetId, wunschId = "") => anmelden(token, rolle, g.senden, g.schliessen, geraetId, { wunschId });

test("Kurz weg: Gerät behält Platz und Kennung, Verpasstes kommt nach", () => {
  const T = "hub-test-1";
  const jill = geraet("jill");
  const gast = geraet("gast");
  const ej = rein(T, "host", jill, "mac");
  const eg = rein(T, "gast", gast, "win");
  const idGast = gast.letztes("hallo").id;
  abmelden(T, eg); // Kanal abgerissen
  assert.equal(istImRaum(T, idGast, "gast"), true);
  assert.equal(jill.anzahl("verlassen"), 0);
  weiterleiten(T, ej.id, { typ: "kandidat", daten: { x: 1 } }, idGast);
  const gast2 = geraet("gast2");
  rein(T, "gast", gast2, "win", idGast);
  const hallo = gast2.letztes("hallo");
  assert.equal(hallo.id, idGast);
  assert.equal(hallo.weiter, true);
  assert.deepEqual(gast2.letztes("signal"), { von: ej.id, typ: "kandidat", daten: { x: 1 } });
  assert.equal(jill.anzahl("beigetreten"), 1); // nur das erste Mal
  assert.equal(jill.anzahl("verlassen"), 0);
});

test("Nach der Nachfrist gilt das Gerät als gegangen", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const T = "hub-test-2";
  const jill = geraet("jill");
  const gast = geraet("gast");
  rein(T, "host", jill, "mac");
  const eg = rein(T, "gast", gast, "win");
  abmelden(T, eg);
  t.mock.timers.tick(NACHFRIST_MS - 1);
  assert.equal(jill.anzahl("verlassen"), 0);
  t.mock.timers.tick(2);
  assert.equal(jill.anzahl("verlassen"), 1);
  assert.equal(zustandVon(T).gastDa, false);
});

test("Ein alter Kanal, der später zugeht, wirft das wieder verbundene Gerät nicht hinaus", () => {
  const T = "hub-test-3";
  const jill = geraet("jill");
  const g1 = geraet("g1");
  rein(T, "host", jill, "mac");
  const e1 = rein(T, "gast", g1, "win");
  const id = g1.letztes("hallo").id;
  const g2 = geraet("g2");
  rein(T, "gast", g2, "win", id); // neuer Kanal, alter noch nicht als zu erkannt
  assert.equal(g1.zu, true);
  abmelden(T, e1); // der alte meldet sich verspätet ab
  weiterleiten(T, jill.letztes("hallo").id, { typ: "kandidat", daten: null }, id);
  assert.equal(g2.anzahl("signal"), 1);
});

test("Neu geladen (ohne Kennung): andere erfahren es, neue Kennung", () => {
  const T = "hub-test-4";
  const jill = geraet("jill");
  const g1 = geraet("g1");
  rein(T, "host", jill, "mac");
  rein(T, "gast", g1, "win");
  const g2 = geraet("g2");
  rein(T, "gast", g2, "win");
  assert.notEqual(g2.letztes("hallo").id, g1.letztes("hallo").id);
  assert.equal(jill.anzahl("verlassen"), 1);
  assert.equal(jill.anzahl("beigetreten"), 2);
});

test("Jill hat drei Plätze, das vierte Gerät verdrängt zuerst ein getrenntes", () => {
  assert.equal(PLAETZE.host, 3);
  const T = "hub-test-5";
  const a = geraet("a");
  const b = geraet("b");
  const c = geraet("c");
  const ea = rein(T, "host", a, "A");
  rein(T, "host", b, "B");
  const ec = rein(T, "host", c, "C");
  assert.equal(a.anzahl("ersetzt") + b.anzahl("ersetzt") + c.anzahl("ersetzt"), 0);
  abmelden(T, ec);
  const d = geraet("d");
  rein(T, "host", d, "D");
  assert.equal(istImRaum(T, ea.id, "host"), true);
  assert.equal(istImRaum(T, ec.id, "host"), false);
  assert.equal(a.anzahl("ersetzt"), 0);
});

test("Bewusst gehen: sofort, ohne Nachfrist", () => {
  const T = "hub-test-6";
  const jill = geraet("jill");
  const gast = geraet("gast");
  rein(T, "host", jill, "mac");
  rein(T, "gast", gast, "win");
  assert.equal(gehen(T, gast.letztes("hallo").id, "gast"), true);
  assert.equal(jill.anzahl("verlassen"), 1);
  assert.equal(gehen(T, "fremd", "gast"), false);
});

test("Rechnung nach der Stunde nur für offene, bezahlte Einzelstunden", async () => {
  const { abrechenbarNachStunde, vorschauNachStunde } = await import("@/lib/invoicing/nachStunde");
  const stunde = { status: "confirmed", parentEmail: "eltern@example.org", offerSnapshot: { type: "session", priceCents: 4500 }, requestedDate: "2026-12-05" };
  assert.equal(abrechenbarNachStunde(stunde), true);
  assert.deepEqual(vorschauNachStunde(stunde), { moeglich: true, betragCents: 4500, an: "eltern@example.org" });
  for (const anders of [
    { frei: true },
    { offerSnapshot: { type: "package", priceCents: 30000 } },
    { offerSnapshot: { type: "session", priceCents: 0 } },
    { invoiceId: "x" },
    { paymentLedgerEntryId: "x" },
    { settledExternally: true },
    { status: "cancelled" },
    { status: "pending" },
    { parentEmail: "" },
  ]) {
    assert.equal(abrechenbarNachStunde({ ...stunde, ...anders }), false, JSON.stringify(anders));
  }
  assert.equal(abrechenbarNachStunde(null), false);
});
