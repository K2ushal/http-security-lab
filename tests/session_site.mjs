// Single-user browser fixture. The fixed lab client receives a random one-use ticket on stdin's companion pipe.
import http from "node:http";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { origin } from "../src/origin.mjs";
const token = () => randomBytes(24).toString("hex");
let ticket = token(),
  session = null,
  clock = 0,
  expires = 0;
let publicReads = 0,
  privateReads = 0;
const sockets = new Set();
const server = http.createServer((req, res) => {
  const { method, url } = req;
  res.setHeader("cache-control", "no-store");
  const send = (status, text = "") => {
    res.writeHead(status);
    res.end(text);
  };
  const authorised =
    session !== null &&
    req.headers.cookie === "sid=" + session &&
    clock < expires;
  if (url === "/") {
    res.setHeader("content-type", "text/html");
    return send(200, "<title>Local cache trial</title>");
  }
  if (url === "/enter" && method === "POST") {
    if (!ticket || req.headers["x-ticket"] !== ticket) return send(401);
    ticket = null;
    session = token();
    expires = clock + 60;
    res.setHeader(
      "set-cookie",
      "sid=" + session + "; HttpOnly; SameSite=Strict; Path=/",
    );
    return send(204);
  }
  if (url === "/advance" && method === "POST" && authorised) {
    clock += 61;
    return send(204);
  }
  if (url === "/guide" && method === "GET") {
    publicReads++;
    return origin(req, res);
  }
  if (url === "/notes" && method === "GET") {
    privateReads++;
    if (!authorised) return send(401);
    req.headers["x-lab-role"] = "editor";
    return origin(req, res);
  }
  if (url === "/counts")
    return send(
      200,
      JSON.stringify({
        publicReads,
        privateReads,
        tcpConnections: sockets.size,
      }),
    );
  send(404);
});
server.on("connection", (socket) => sockets.add(socket));
server.listen(0, "127.0.0.1");
await once(server, "listening");
console.log(JSON.stringify({ port: server.address().port, ticket }));
process.stdin.resume();
process.stdin.on("end", () => process.exit(0));
setTimeout(() => process.exit(1), 30000);
