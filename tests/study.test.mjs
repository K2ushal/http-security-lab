import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { study, exercises, fixture, flag } from "../src/study.mjs";
const { results } = JSON.parse(
  readFileSync(new URL("../reports/trace.json", import.meta.url), "utf8"),
);
const stats = study(results);
test("12 untouched controls and 36 distinct controlled edits", () => {
  assert.equal(stats.rows.length, 48);
  assert.equal(new Set(stats.rows.map((r) => r.id + "/" + r.variant)).size, 48);
  assert.equal(stats.rows.filter((r) => r.variant === "clean").length, 12);
  for (const counts of Object.values(stats.counts))
    assert.equal(counts.clean, 0);
});
test("copy edits never alter a captured trace", () => {
  const copy = structuredClone(results);
  study(results);
  exercises(results);
  assert.deepEqual(results, copy);
  assert.throws(() => fixture(results[0], "other"), /Unknown fixture/);
});
test("original blind spot and correction remain reproducible", () => {
  assert.deepEqual(
    stats.rows
      .filter((r) => r.variant !== "clean" && !r.flags.combined)
      .map((r) => [r.id, r.variant, r.field]),
    [["method", "shared", "content-type"]],
  );
  for (const r of stats.rows)
    assert.equal(r.flags.revised, r.variant !== "clean");
});
test("agreement flags only asymmetric variants", () => {
  for (const r of stats.rows) {
    assert.equal(r.flags.pair, r.variant === "edge-h2");
    assert.equal(r.flags.hop, r.variant.startsWith("edge"));
  }
});
test("revised rule catches absent media types without consulting case labels", () => {
  const s = results[0],
    runs = fixture(s, "clean");
  for (const r of runs)
    for (const side of ["client", "upstream"])
      delete r.trace[side].headers["content-type"];
  assert.equal(flag(s, runs).revised, true);
});
test("case answers refer to a decisive field and match the reference evidence", () => {
  const cards = exercises(results);
  assert.equal(cards.length, 8);
  for (const c of cards) {
    const a = c.answer;
    assert.equal(a.changed, a.decision !== "Clear");
    const read = (r) =>
      a.field === "body" ? r.body : (r.headers[a.field] ?? null);
    assert.equal(
      c.evidence.some((r) => read(r.client) !== a.reference),
      a.changed,
    );
    for (const r of a.retest) assert.equal(read(r.client), a.reference);
  }
});
