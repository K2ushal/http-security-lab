const $ = (selector) => document.querySelector(selector);
const { results } = JSON.parse($("#dataset").textContent);
const text = (selector, value) => ($(selector).textContent = value);
function add(parent, tag, value) {
  const child = document.createElement(tag);
  child.textContent = value;
  parent.append(child);
  return child;
}
const tabs = [...document.querySelectorAll("#protocols button")];
const filter = $("#filter");
let current = results.find((s) => !s.pass) || results[0],
  protocol = 1;
for (const group of new Set(results.map((s) => s.group)))
  add(filter, "option", group);
for (const [caption, n] of [
  ["Scenarios", results.length],
  ["Exchanges", results.flatMap((s) => s.runs).length],
  ["Passed", results.filter((s) => s.pass).length],
]) {
  const tile = add($("#summary"), "span", "");
  add(tile, "b", n);
  tile.append(caption);
}
const fields = (h) =>
  Object.entries(h)
    .map(([k, v]) => k + ": " + v)
    .join("\n");
function render() {
  const s = current,
    run = s.runs[protocol],
    t = run.trace;
  document
    .querySelectorAll("nav button")
    .forEach((b) => b.setAttribute("aria-current", b.dataset.id === s.id));
  tabs.forEach((b, i) => b.setAttribute("aria-pressed", i === protocol));
  text("#category", s.group.toUpperCase());
  text("#state", s.equivalent ? "Responses match" : "Responses differ");
  $("#state").className = s.equivalent ? "" : "bad";
  text("h2", s.title);
  text("#question", s.question);
  text("#path", t.edge.method + " " + t.edge.path);
  const flow = $("#flow");
  flow.replaceChildren();
  for (const [title, caption] of [
    ["Client", t.tls],
    ["TLS proxy", "HTTP/" + t.edge.version],
    ["Origin", "HTTP/" + t.origin.version],
    ["Response", t.client.status + " status"],
  ]) {
    if (flow.children.length) add(flow, "span", "→");
    const node = add(flow, "div", "");
    add(node, "b", title);
    node.append(caption);
  }
  text(
    "#change",
    protocol === 1
      ? "The proxy reads HTTP/2 pseudo-headers and creates an HTTP/1.1 request with a Host field for the local origin."
      : "Both hops use HTTP/1.1. The proxy sends a new Host value for its local destination.",
  );
  for (const [id, hop] of [
    ["#incoming", t.edge],
    ["#forward", t.origin],
  ]) {
    text(
      id,
      [
        hop.fields.join("  "),
        "Destination: " + hop.authority,
        fields(hop.headers),
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  text(
    "#response",
    fields(t.client.headers) + "\n\nBody: " + (t.client.body || "(empty)"),
  );
  text(
    "#count",
    run.checks.filter((c) => c.pass).length +
      " / " +
      run.checks.length +
      " checks passed",
  );
  $("#checks").replaceChildren();
  for (const c of run.checks) {
    const row = add($("#checks"), "div", (c.pass ? "✓ " : "✕ ") + c.name);
    if (!c.pass) {
      row.className = "bad";
      add(row, "pre", JSON.stringify(c, null, 2));
    }
  }
  text("#raw", JSON.stringify(t, null, 2));
}
function menu() {
  const nav = $("nav");
  nav.replaceChildren();
  const list = results.filter((s) => !filter.value || s.group === filter.value);
  if (!list.includes(current)) current = list[0];
  for (const s of list) {
    const b = add(nav, "button", "");
    b.dataset.id = s.id;
    add(b, "span", String(results.indexOf(s) + 1).padStart(2, "0"));
    b.append((s.pass ? "" : "FAIL · ") + s.title);
    b.onclick = () => {
      current = s;
      render();
    };
  }
  render();
}
tabs.forEach(
  (b, i) =>
    (b.onclick = () => {
      protocol = i;
      render();
    }),
);
filter.onchange = menu;
menu();
