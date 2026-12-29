import { study, markdown, exercises } from "./study.mjs";
import { measure } from "./checks.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const path = (name) => new URL("../" + name, import.meta.url);
const read = (name) => readFile(path(name), "utf8");
const report = await measure();
const json = JSON.stringify(report, null, 2) + "\n";
const html = await read("viewer/template.html");
const css = await read("viewer/style.css"),
  script = await read("viewer/view.js");
const page = html
  .replace("/*STYLE*/", () => css)
  .replace("/*DATA*/", () => JSON.stringify(report).replaceAll("<", "\\u003c"))
  .replace("/*SCRIPT*/", () => script);
const artifacts = { "reports/trace.json": json, "reports/index.html": page };
const reviewJS = await read("viewer/review.js");
const analysis = study(report.results);
if (
  Object.values(analysis.counts).some((c) => c.clean !== 0) ||
  analysis.rows.some((r) => r.flags.revised !== (r.variant !== "clean"))
) {
  console.error("Unexpected control or retest outcome");
  process.exitCode = 1;
}
artifacts["reports/comparison.md"] = markdown(analysis);
artifacts["reports/comparison.json"] = JSON.stringify(analysis, null, 2) + "\n";
artifacts["reports/review.html"] = (await read("viewer/review.html"))
  .replace("/*DATA*/", () =>
    JSON.stringify(exercises(report.results)).replaceAll("<", "\\u003c"),
  )
  .replace("/*SCRIPT*/", () => reviewJS);
for (const s of report.results) {
  console.log(
    s.pass ? "PASS" : "FAIL",
    s.id,
    s.runs.map((r) => r.trace.client.status).join(" / "),
  );
  for (const r of s.runs)
    for (const c of r.checks) if (!c.pass) console.error(c);
}
if (report.results.some((s) => !s.pass)) process.exitCode = 1;
if (process.argv.includes("--check")) {
  for (const [name, value] of Object.entries(artifacts)) {
    if (value !== (await read(name))) {
      console.error("Run npm run lab to refresh " + name);
      process.exitCode = 1;
    }
  }
} else {
  await mkdir(path("reports"), { recursive: true });
  for (const [name, value] of Object.entries(artifacts))
    await writeFile(path(name), value);
  console.log("Open reports/index.html in a browser.");
}
