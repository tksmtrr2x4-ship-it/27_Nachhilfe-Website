import test from "node:test";
import assert from "node:assert/strict";
import { pauseAktiv, pauseCookie } from "../lib/weihnachtspause.js";

test("Weihnachtspause: 24.12. bis einschließlich 6.1., Ortszeit", () => {
  assert.equal(pauseAktiv(new Date("2026-12-23T23:59:59+01:00")), false);
  assert.equal(pauseAktiv(new Date("2026-12-24T00:00:00+01:00")), true);
  assert.equal(pauseAktiv(new Date("2027-01-06T23:59:59+01:00")), true);
  assert.equal(pauseAktiv(new Date("2027-01-07T00:00:00+01:00")), false);
});

test("Weihnachtspause: Der Cookie läuft mit der Pause ab", () => {
  assert.equal(
    pauseCookie(),
    "lernsprung_pause=1; Path=/; Expires=Wed, 06 Jan 2027 23:00:00 GMT; SameSite=Lax; Secure"
  );
  assert.ok(!pauseCookie({ sicher: false }).includes("Secure"));
});
