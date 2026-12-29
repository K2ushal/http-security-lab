import http from "node:http";
import https from "node:https";
import http2 from "node:http2";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { origin } from "./origin.mjs";

const host = "127.0.0.1";
const requestFields = [
  "if-none-match",
  "origin",
  "access-control-request-method",
  "x-lab-role",
];
const responseFields = [
  "content-type",
  "content-length",
  "etag",
  "cache-control",
  "vary",
  "allow",
  "access-control-allow-methods",
  "access-control-allow-origin",
  "www-authenticate",
];
function pick(headers, keys) {
  return Object.fromEntries(
    keys
      .filter((k) => headers[k] !== undefined)
      .map((k) => [k, String(headers[k])]),
  );
}
function certificate() {
  const d = mkdtempSync(join(tmpdir(), "http-lab-"));
  try {
    const key = join(d, "key.pem"),
      cert = join(d, "cert.pem");
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=localhost",
        "-addext",
        "subjectAltName=DNS:localhost,IP:127.0.0.1",
        "-keyout",
        key,
        "-out",
        cert,
      ],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
    return { key: readFileSync(key), cert: readFileSync(cert) };
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}
async function listen(server) {
  server.listen(0, host);
  await once(server, "listening");
  return server.address().port;
}
function snapshot(req) {
  return {
    method: req.method,
    path: req.url,
    headers: pick(req.headers, requestFields),
    version: req.httpVersion,
    authority: req.headers[":authority"] ?? req.headers.host,
    fields:
      req.httpVersionMajor === 2
        ? [":method", ":path", ":authority", ":scheme"].filter(
            (k) => k in req.headers,
          )
        : ["host"],
  };
}
async function read(stream) {
  let body = "";
  stream.setEncoding("utf8");
  for await (const chunk of stream) body += chunk;
  return body;
}
async function roundTrip(client, opts) {
  const req = client.request({ ...opts, agent: false, timeout: 4000 });
  req.on("timeout", () => req.destroy(new Error("Local request timed out")));
  const next = once(req, "response");
  req.end();
  const [res] = await next;
  return {
    status: res.statusCode,
    headers: pick(res.headers, responseFields),
    body: await read(res),
  };
}
async function viaH2(port, ca, { method, path, headers }) {
  const session = http2.connect("https://" + host + ":" + port, {
    ca,
    servername: "localhost",
  });
  const failure = new Promise((_, reject) => session.on("error", reject));
  session.setTimeout(4000, () =>
    session.destroy(new Error("Session timed out")),
  );
  try {
    return await Promise.race([
      failure,
      (async () => {
        const stream = session.request({
          ":method": method,
          ":path": path,
          ...headers,
        });
        const next = once(stream, "response");
        stream.end();
        const [h] = await next;
        return {
          status: h[":status"],
          headers: pick(h, responseFields),
          body: await read(stream),
        };
      })(),
    ]);
  } finally {
    session.destroy();
  }
}
// Both listeners are temporary. No URL, DNS target or forwarding destination comes from a user.
export async function withLab(run) {
  const tls = certificate();
  const traces = new Map();
  const backend = http.createServer((req, res) => {
    const t = traces.get(req.headers["x-lab-id"]);
    if (!t) {
      res.writeHead(404).end();
      return;
    }
    t.origin = snapshot(req);
    origin(req, res);
  });
  let edge;
  try {
    const backendPort = await listen(backend);
    edge = http2.createSecureServer(
      { ...tls, allowHTTP1: true },
      async (req, res) => {
        const id = req.headers["x-lab-id"];
        const t = traces.get(id);
        if (!t) {
          res.writeHead(404).end();
          return;
        }
        req.resume();
        t.edge = snapshot(req);
        t.alpn = req.socket.alpnProtocol;
        t.tls = req.socket.getProtocol();
        try {
          t.upstream = await roundTrip(http, {
            host,
            port: backendPort,
            method: req.method,
            path: req.url,
            headers: { ...t.edge.headers, "x-lab-id": id },
          });
          res.writeHead(t.upstream.status, t.upstream.headers);
          res.end(t.upstream.body);
        } catch (err) {
          t.error = err.message;
          res.writeHead(502).end();
        }
      },
    );
    const port = await listen(edge);
    return await run(async (scenario, version) => {
      const id = scenario.id + "-" + version;
      const trace = {};
      traces.set(id, trace);
      try {
        const { method, path, headers } = scenario.request;
        const opts = { method, path, headers: { ...headers, "x-lab-id": id } };
        trace.client =
          version === "2.0"
            ? await viaH2(port, tls.cert, opts)
            : await roundTrip(https, {
                host,
                port,
                ca: tls.cert,
                servername: "localhost",
                ALPNProtocols: ["http/1.1"],
                ...opts,
              });
        if (trace.error) throw new Error(trace.error);
        // Preserve host identities but remove ephemeral ports from the reproducible report.
        for (const hop of [trace.edge, trace.origin]) {
          if ([host + ":" + port, "localhost:" + port].includes(hop.authority))
            hop.authority = hop.authority.split(":")[0] + ":EDGE";
          if (hop.authority === host + ":" + backendPort)
            hop.authority = "loopback:origin";
        }
        return trace;
      } finally {
        traces.delete(id);
      }
    });
  } finally {
    if (edge?.listening) edge.close();
    backend.close();
  }
}
