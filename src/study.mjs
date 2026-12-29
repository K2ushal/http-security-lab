// All interventions operate on response copies in memory, after the sockets close.
import { isDeepStrictEqual as equal } from "node:util";
import { assess } from "./checks.mjs";

const variants = ["clean", "shared", "edge-both", "edge-h2"];
const checks = ["status", "pair", "hop", "contract", "combined", "revised"];
export const names = {
  status: "Expected status only",
  pair: "Protocol agreement",
  hop: "Proxy fidelity",
  contract: "Application contract",
  combined: "Original checks together",
  revised: "With media-type requirement",
};
// One fixed change per scenario. The final case probes an unchecked field.
const edits = {
  read: ["etag", null],
  head: ["content-length", "0"],
  fresh: ["etag", '"guide-v0"'],
  stale: ["status", 203],
  guest: ["www-authenticate", null],
  member: ["body", "Draft notes v01"],
  editor: ["cache-control", "public, max-age=60"],
  preflight: ["access-control-allow-methods", null],
  other: ["access-control-allow-origin", "https://other.example"],
  allowed: ["vary", null],
  query: ["body", '["web security","http"]'],
  method: ["content-type", "text/html"],
};
function revise(reply, [field, value]) {
  if (field === "status" || field === "body") reply[field] = value;
  else if (value === null) delete reply.headers[field];
  else reply.headers[field] = value;
}
export function fixture(s, variant) {
  if (!variants.includes(variant) || !Object.hasOwn(edits, s.id))
    throw Error("Unknown fixture");
  const runs = structuredClone(s.runs).map(({ version, trace }) => ({
    version,
    trace,
  }));
  for (const { version, trace } of runs) {
    if (variant === "clean" || (variant === "edge-h2" && version !== "2.0"))
      continue;
    revise(trace.client, edits[s.id]);
    if (variant === "shared") revise(trace.upstream, edits[s.id]);
  }
  return runs;
}
export function flag(s, runs) {
  const [a, b] = runs.map((r) => r.trace.client);
  const flags = {
    status: runs.some((r) => r.trace.client.status !== s.expected.status),
    pair: !equal(a, b),
    hop: runs.some((r) => !equal(r.trace.upstream, r.trace.client)),
    contract: runs.some(({ trace, version }) => {
      const outcome = assess(s, version, trace);
      return outcome.checks.some(
        (c) => !c.pass && c.name !== "Response preserved",
      );
    }),
  };
  flags.combined = Object.values(flags).some(Boolean);
  flags.revised =
    flags.combined ||
    runs.some(
      (r) =>
        r.trace.client.headers["content-type"] !== "text/plain; charset=utf-8",
    );
  return flags;
}
export function study(results) {
  const rows = results.flatMap((s) =>
    variants.map((variant) => ({
      id: s.id,
      variant,
      field: variant === "clean" ? null : edits[s.id][0],
      flags: flag(s, fixture(s, variant)),
    })),
  );
  const counts = Object.fromEntries(
    checks.map((k) => [
      k,
      Object.fromEntries(
        variants.map((v) => [
          v,
          rows.filter((r) => r.variant === v && r.flags[k]).length,
        ]),
      ),
    ]),
  );
  return { names, counts, rows };
}
const briefs = [
  [
    "member",
    "shared",
    "Material",
    "body",
    "A reader must never receive the draft text, even on a denied response.",
    "Both copies retain the denial status but include the draft in the body. The first observation is already wrong at the upstream boundary. The record cannot identify the responsible function.",
    "Return a fixed denial representation and check its body as well as its status for both versions.",
  ],
  [
    "other",
    "clean",
    "Clear",
    "access-control-allow-origin",
    "Only the named reader site may receive an explicit cross-origin grant.",
    "A successful public GET is expected. The absence of a grant for the other site satisfies this rule. The trace alone cannot prove what a browser displayed.",
    "Retain a separate browser check for what page scripts can read.",
  ],
  [
    "editor",
    "edge-h2",
    "Material",
    "cache-control",
    "An editor may see draft notes. Every copy of that response must prohibit storage.",
    "Only the HTTP/2 client receives a public storage directive. The upstream observation still prohibits storage. This is a policy violation, with no evidence that a cache actually stored the response.",
    "Preserve the origin policy through translation. Check the final header on both paths.",
  ],
  [
    "allowed",
    "edge-both",
    "Limited",
    "vary",
    "The public guide must vary its response by Origin.",
    "Both client copies lose Vary after the upstream observation. A cache could reuse an inappropriate variant. No private content is present in this fixture.",
    "Preserve Vary at the edge and verify both the allowed and other reader cases.",
  ],
  [
    "head",
    "clean",
    "Clear",
    "content-length",
    "HEAD must describe the 16-byte guide and transfer no response body.",
    "The representation length describes GET. An empty HEAD body with a length of 16 meets this requirement.",
    "Keep the paired GET and HEAD test when the guide changes.",
  ],
  [
    "guest",
    "shared",
    "Limited",
    "www-authenticate",
    "A guest denied with 401 must receive the lab authentication challenge.",
    "Both upstream observations lack the challenge. No draft data is present. This breaks the challenge contract without establishing a confidentiality failure.",
    "Restore the challenge for guest responses and keep the logged-in reader case separate.",
  ],
  [
    "method",
    "shared",
    "Limited",
    "content-type",
    "All document-service messages in this lab must use text/plain; charset=utf-8.",
    "The copies agree on the wrong media type. The original automated contract only specifies status, body and Allow for this case. Manual review catches an omission in the test specification.",
    "Add an explicit media-type assertion for this response and confirm that the modified fixture fails.",
  ],
  [
    "query",
    "edge-h2",
    "Limited",
    "body",
    "The topic listing must contain both labels, in order, on either transport.",
    "The HTTP/2 client receives the two topics in reverse order. This establishes a change in ordering within the fixture, without evidence of a permission change.",
    "Check the full returned list against the two input labels and compare the proxy output with the origin.",
  ],
];
export function exercises(results) {
  return briefs.map(
    ([id, variant, decision, field, rule, reason, action], i) => {
      const s = results.find((s) => s.id === id);
      const extract = (v) =>
        fixture(s, v).map(({ version, trace }) => ({
          version,
          upstream: trace.upstream,
          client: trace.client,
        }));
      const retest = extract("clean");
      const evidence = extract(variant);
      const read = (r) =>
        field === "body" ? r.body : (r.headers[field] ?? null);
      return {
        number: i + 1,
        title: [
          "Editorial access",
          "Public guide",
          "Private storage",
          "Response variants",
          "Representation size",
          "Guest access",
          "Read-only route",
          "Topic list",
        ][i],
        request: s.request,
        rule,
        evidence,
        answer: {
          decision,
          field,
          reason,
          action,
          retest,
          reference: read(retest[0].client),
          changed: evidence.some((r, j) => !equal(r, retest[j])),
        },
      };
    },
  );
}
export function markdown({ counts, names, rows }) {
  const lines = [
    "# Measured comparison",
    "",
    "Each column has 12 cases. A flag means that a check detected a difference. Only the clean column contains unedited observations.",
    "",
    "| Check | Clean | Both hops, both protocols | Client only, both protocols | HTTP/2 client only | Changed cases flagged |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const [k, v] of Object.entries(counts)) {
    const n = v.shared + v["edge-both"] + v["edge-h2"];
    lines.push(
      "| " +
        [names[k], ...variants.map((x) => v[x]), n + " / 36"].join(" | ") +
        " |",
    );
  }
  lines.push("", "## Changed cases missed by the original checks", "");
  for (const r of rows.filter(
    (r) => r.variant !== "clean" && !r.flags.combined,
  ))
    lines.push("- " + r.id + " / " + r.variant + " / " + r.field);
  lines.push(
    "",
    "Flags describe this fixed data set. They do not measure detection rates for other software. See the [method and interpretation](../docs/review.md).",
    "",
  );
  return lines.join("\n");
}
