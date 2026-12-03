import { test } from "node:test";
import assert from "node:assert/strict";
import { RUHE_MS, beruehrungIgnorieren, istGeste, strichNachholen } from "@/components/raum/stiftSchutz";
import { boxSchneidet, boxVereinen, punkteBox, strichBox } from "@/components/raum/tafelModell";

test("Handballen zählt nicht, solange der Stift schreibt oder gerade geschrieben hat", () => {
  assert.equal(beruehrungIgnorieren({ stiftUnten: true, letzterStift: 0, jetzt: 99999 }), true);
  assert.equal(beruehrungIgnorieren({ stiftUnten: false, letzterStift: 1000, jetzt: 1000 + RUHE_MS - 1 }), true);
  assert.equal(beruehrungIgnorieren({ stiftUnten: false, letzterStift: 1000, jetzt: 1000 + RUHE_MS }), false);
  assert.equal(beruehrungIgnorieren({ stiftUnten: false, letzterStift: 0, jetzt: 5000 }), false);
});

test("Zwei ruhende Auflagepunkte sind keine Geste, Ziehen und Spreizen schon", () => {
  const p = (x, y, sx = x, sy = y) => ({ x, y, startX: sx, startY: sy });
  assert.equal(istGeste(p(103, 102, 100, 100), p(202, 101, 200, 100)), false);
  assert.equal(istGeste(p(80, 100, 100, 100), p(220, 100, 200, 100)), true);
  assert.equal(istGeste(p(100, 140, 100, 100), p(200, 140, 200, 100)), true);
});

test("Verschlucktes Aufsetzen wird nachgeholt, Schweben zeichnet nicht", () => {
  assert.equal(strichNachholen({ stiftUnten: false, hatStrich: false, druck: 0.3, knoepfe: 1 }), true);
  assert.equal(strichNachholen({ stiftUnten: false, hatStrich: false, druck: 0, knoepfe: 0 }), false);
  assert.equal(strichNachholen({ stiftUnten: true, hatStrich: false, druck: 0.3, knoepfe: 1 }), false);
  assert.equal(strichNachholen({ stiftUnten: false, hatStrich: true, druck: 0.3, knoepfe: 1 }), false);
});

test("Ausschnitte: nur der veränderte Fleck", () => {
  assert.equal(punkteBox([]), null);
  assert.deepEqual(punkteBox([10, 20, 30, 5], 2), { x0: 8, y0: 3, x1: 32, y1: 22 });
  assert.deepEqual(punkteBox([0, 0, 10, 10, 20, 20], 0, 1), { x0: 10, y0: 10, x1: 20, y1: 20 });
  const marker = strichBox({ werkzeug: "marker", breite: 4, punkte: [100, 100] });
  assert.deepEqual(marker, { x0: 88, y0: 88, x1: 112, y1: 112 });
  assert.deepEqual(boxVereinen(null, marker), marker);
  assert.equal(boxSchneidet({ x0: 0, y0: 0, x1: 5, y1: 5 }, { x0: 6, y0: 0, x1: 9, y1: 5 }), false);
  assert.equal(boxSchneidet({ x0: 0, y0: 0, x1: 5, y1: 5 }, { x0: 5, y0: 5, x1: 9, y1: 9 }), true);
});
