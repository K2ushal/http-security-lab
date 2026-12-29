import { isDeepStrictEqual as same } from "node:util";
import { cases } from "./scenarios.mjs";
import { withLab } from "./transport.mjs";

export function assess(s, version, t) {
  const checks = [];
  function check(name, actual, expected) {
    checks.push({
      name,
      pass: same(actual, expected),
      ...(!same(actual, expected) ? { actual, expected } : {}),
    });
  }
  check(
    "TLS protocol negotiation",
    t.alpn,
    version === "2.0" ? "h2" : "http/1.1",
  );
  check("Edge HTTP version", t.edge.version, version);
  check("Origin HTTP version", t.origin.version, "1.1");
  for (const hop of ["edge", "origin"]) {
    for (const key of ["method", "path", "headers"])
      check(hop + " " + key, t[hop][key], s.request[key]);
  }
  check("Response preserved", t.client, t.upstream);
  check("Status", t.client.status, s.expected.status);
  check("Body", t.client.body, s.expected.body);
  for (const [k, v] of Object.entries(s.expected.fields))
    check(k, t.client.headers[k] ?? null, v);
  return { version, trace: t, checks, pass: checks.every((x) => x.pass) };
}
export async function measure() {
  return withLab(async (issue) => {
    const results = [];
    for (const s of cases) {
      const runs = [];
      for (const v of ["1.1", "2.0"])
        runs.push(assess(s, v, await issue(s, v)));
      const equivalent = same(runs[0].trace.client, runs[1].trace.client);
      results.push({
        ...s,
        runs,
        equivalent,
        pass: equivalent && runs.every((r) => r.pass),
      });
    }
    return { schema: 1, results };
  });
}
