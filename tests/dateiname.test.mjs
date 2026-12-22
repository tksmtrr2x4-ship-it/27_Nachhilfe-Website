import test from "node:test";
import assert from "node:assert/strict";
import { filenameOf } from "../components/admin/ui/pinFetch.js";

const antwort = (kopf) => ({ headers: new Headers(kopf ? { "Content-Disposition": kopf } : {}) });

test("Dateiname: Umlaute aus filename*, sonst die ASCII-Fassung", () => {
  assert.equal(filenameOf(antwort(`attachment; filename="_bung.pdf"; filename*=UTF-8''%C3%9Cbung.pdf`)), "Übung.pdf");
  assert.equal(filenameOf(antwort('attachment; filename="Rechnung.pdf"')), "Rechnung.pdf");
  assert.equal(filenameOf(antwort(`attachment; filename="a.pdf"; filename*=UTF-8''%E0%A4%A`)), "a.pdf");
  assert.equal(filenameOf(antwort("")), undefined);
});
