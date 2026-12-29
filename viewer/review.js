const $ = (id) => document.getElementById(id);
const data = JSON.parse($("dataset").textContent);
const drafts = data.map(() => ({ decision: "", field: "", notes: "" }));
let i = 0;
function add(parent, tag, value) {
  const el = document.createElement(tag);
  el.textContent = value;
  parent.append(el);
  return el;
}
const menu = data.map((s, j) => {
  const b = add($("cases"), "button", j + 1);
  b.onclick = () => show(j);
  return b;
});
const form = document.querySelector("form");
const controls = ["decision", "field", "notes"];
const fields = [
  "status",
  "body",
  "access-control-allow-origin",
  "cache-control",
  "content-length",
  "content-type",
  "vary",
  "www-authenticate",
];
for (const v of ["", ...fields])
  add($("field"), "option", v || "Choose a field").value = v;
form.oninput = () => {
  for (const k of controls) drafts[i][k] = $(k).value;
};
function show(j) {
  i = j;
  const s = data[i],
    d = drafts[i],
    a = s.answer;
  menu.forEach((b, k) => {
    b.setAttribute("aria-current", i === k);
    b.className = drafts[k].done ? "done" : "";
  });
  const done = drafts.filter((x) => x.done);
  $("summary").textContent =
    done.length +
    " / " +
    data.length +
    " reviewed · " +
    done.filter((x) => x.correct).length +
    " fully correct";
  $("index").textContent = "CASE 0" + s.number + "   /   08";
  $("title").textContent = s.title;
  $("rule").textContent = s.rule;
  $("request").textContent = [
    s.request.method + " " + s.request.path,
    ...Object.entries(s.request.headers).map(([k, v]) => k + ": " + v),
  ].join("\n");
  $("evidence").replaceChildren();
  for (const r of s.evidence) {
    add($("evidence"), "b", "HTTP/" + r.version);
    const table = add($("evidence"), "table", "");
    const head = add(table, "tr", "");
    for (const name of ["Field", "Upstream", "Client"]) add(head, "th", name);
    for (const name of [
      "status",
      "body",
      ...new Set([
        ...Object.keys(r.upstream.headers),
        ...Object.keys(r.client.headers),
      ]),
    ]) {
      const row = add(table, "tr", "");
      add(row, "td", name);
      for (const p of [r.upstream, r.client]) {
        const value = p[name] ?? p.headers[name] ?? "—";
        add(row, "td", value === "" ? "(empty)" : value);
      }
    }
  }
  for (const k of controls) {
    $(k).value = d[k];
    $(k).disabled = !!d.done;
  }
  $("submit").hidden = !!d.done;
  $("next").hidden = !d.done || done.length === data.length;
  const box = $("feedback");
  box.hidden = !d.done;
  box.replaceChildren();
  if (d.done) {
    add(box, "b", d.correct ? "Correct assessment" : "Review the evidence");
    add(box, "p", a.decision + " · " + a.field);
    add(box, "p", a.reason);
    add(box, "b", "Follow-up");
    add(box, "p", a.action);
    add(box, "b", "Clean reference · " + a.field);
    add(box, "p", a.reference ?? "Absent");
    const link = add(box, "details", "");
    add(link, "summary", "Compare clean records");
    add(link, "code", JSON.stringify(a.retest, null, 2));
  }
}
form.onsubmit = (e) => {
  e.preventDefault();
  form.oninput();
  const d = drafts[i],
    a = data[i].answer;
  if (d.notes.trim().length < 10) {
    $("notes").focus();
    return;
  }
  d.done = true;
  d.correct = d.decision === a.decision && d.field === a.field;
  show(i);
  $("feedback").scrollIntoView({ block: "nearest" });
};
$("next").onclick = () => {
  show(drafts.findIndex((x) => !x.done));
  window.scrollTo(0, 0);
};
$("export").onclick = () => {
  const output = [
    "HTTP Security Lab | Synthetic case review",
    "Only impact and field choices are scored.",
  ];
  for (const [j, d] of drafts.entries()) {
    const s = data[j];
    output.push(
      "",
      s.number + ". " + s.title,
      s.rule,
      "My call: " + d.decision + " / " + d.field,
      d.notes,
    );
    if (d.done)
      output.push(
        "Reference: " + s.answer.decision + " / " + s.answer.field,
        s.answer.reason,
        s.answer.action,
      );
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([output.join("\n")], { type: "text/plain" }),
  );
  a.download = "case-notes.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
show(0);
