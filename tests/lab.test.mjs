import test from "node:test";
import assert from "node:assert/strict";
import { measure, assess } from "../src/checks.mjs";
const { results } = await measure();
const scenario = (id) => results.find((x) => x.id === id);
test("all fixed cases have distinct identifiers and both transports", () => {
  assert.equal(new Set(results.map((s) => s.id)).size, 12);
  for (const s of results) {
    assert.deepEqual(
      s.runs.map((r) => r.version),
      ["1.1", "2.0"],
    );
    assert.ok(s.equivalent, s.id);
    assert.ok(s.pass, s.id);
  }
});
for (const s of results) {
  test(s.id + " — " + s.title, () => {
    for (const r of s.runs) {
      assert.deepEqual(
        r.checks.filter((c) => !c.pass),
        [],
      );
      assert.ok(r.trace.origin.fields.includes("host"));
      assert.ok(
        r.trace.edge.fields.includes(
          r.version === "2.0" ? ":authority" : "host",
        ),
      );
    }
  });
}
test("HEAD advertises the actual GET length without transferring a body", () => {
  const size = Buffer.byteLength(scenario("read").runs[0].trace.client.body);
  for (const { trace } of scenario("head").runs) {
    assert.equal(Number(trace.client.headers["content-length"]), size);
    assert.equal(trace.client.body, "");
  }
});
test("read access and browser access are separate observations", () => {
  const a = scenario("other").runs[1].trace.client;
  const b = scenario("allowed").runs[1].trace.client;
  assert.equal(a.status, b.status);
  assert.equal(a.body, b.body);
  assert.equal(a.headers["access-control-allow-origin"], undefined);
  assert.equal(
    b.headers["access-control-allow-origin"],
    "https://reader.example",
  );
});
// Negative controls change saved objects only. No extra requests are sent.
for (const [id, name, change] of [
  ["editor", "cache-control", (t) => delete t.client.headers["cache-control"]],
  ["read", "TLS protocol negotiation", (t) => (t.alpn = "http/1.1")],
  ["guest", "Status", (t) => (t.client.status = 200)],
  ["head", "Body", (t) => (t.client.body = "unexpected")],
  ["query", "origin path", (t) => (t.origin.path = "/topics")],
  [
    "other",
    "access-control-allow-origin",
    (t) => (t.client.headers["access-control-allow-origin"] = "*"),
  ],
  ["read", "Response preserved", (t) => (t.upstream.body = "changed")],
]) {
  test("negative control detects changed " + name, () => {
    const s = scenario(id),
      t = structuredClone(s.runs[1].trace);
    change(t);
    const r = assess(s, "2.0", t);
    assert.equal(r.pass, false);
    assert.equal(r.checks.find((c) => c.name === name).pass, false);
  });
}
