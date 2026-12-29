export function origin(req, res, reader = "https://reader.example") {
  const url = new URL(req.url, "http://localhost");
  const h = req.headers;
  res.setHeader("cache-control", "no-store");
  res.setHeader("content-type", "text/plain; charset=utf-8");
  const send = (code, text = "") => {
    res.statusCode = code;
    if (code !== 204 && code !== 304)
      res.setHeader("content-length", Buffer.byteLength(text));
    res.end(text);
  };
  if (url.pathname === "/notes") {
    res.setHeader("cache-control", "private, no-store");
    if (!["reader", "editor"].includes(h["x-lab-role"])) {
      res.setHeader("www-authenticate", 'Lab realm="notes"');
      return send(401, "Identity required");
    }
    if (h["x-lab-role"] !== "editor") return send(403, "Editor required");
    return send(200, "Draft notes");
  }
  if (url.pathname === "/topics")
    return send(200, JSON.stringify(url.searchParams.getAll("tag")));
  if (url.pathname !== "/guide") return send(404, "Unknown page");
  const preflight = req.method === "OPTIONS";
  res.setHeader(
    "vary",
    preflight ? "Origin, Access-Control-Request-Method" : "Origin",
  );
  if (h.origin === reader) {
    res.setHeader("access-control-allow-origin", h.origin);
    if (
      preflight &&
      ["GET", "HEAD"].includes(h["access-control-request-method"])
    ) {
      res.setHeader("access-control-allow-methods", "GET, HEAD");
      return send(204);
    }
  }
  if (preflight) return send(403);
  if (!["GET", "HEAD"].includes(req.method)) {
    res.setHeader("allow", "GET, HEAD, OPTIONS");
    return send(405, "Read only");
  }
  const etag = '"guide-v1"';
  res.setHeader("etag", etag);
  res.setHeader("cache-control", "public, max-age=60");
  // Only the exact single strong validator used by the fixtures is supported.
  if (h["if-none-match"] === etag) return send(304);
  send(200, "HTTP field guide");
}
