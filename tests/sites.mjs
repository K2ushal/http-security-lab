// Three local origins: two readers and one document. Only one reader is granted access.
import http from "node:http";
import { once } from "node:events";
import { origin } from "../src/origin.mjs";
async function site(handler) {
  const server = http.createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
}
const blank = (_, res) => {
  res.setHeader("content-type", "text/html");
  res.end("<title>Reader</title>");
};
const allowed = await site(blank);
const other = await site(blank);
const docs = await site((req, res) => {
  res.once("finish", () =>
    console.log(
      JSON.stringify({ origin: req.headers.origin, status: res.statusCode }),
    ),
  );
  origin(req, res, allowed);
});
console.log(JSON.stringify({ allowed, other, docs }));
process.stdin.resume();
process.stdin.on("end", () => process.exit(0));
setTimeout(() => process.exit(1), 30000);
