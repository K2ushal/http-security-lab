"""Four fixed document operations over a loopback HTTP/3 connection."""

import asyncio
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
from aioquic.asyncio import serve, connect, QuicConnectionProtocol
from aioquic.h3.connection import H3Connection, H3_ALPN
from aioquic.h3.events import HeadersReceived, DataReceived
from aioquic.quic.configuration import QuicConfiguration
from aioquic.quic.events import HandshakeCompleted, ConnectionTerminated

ROOT = Path(__file__).resolve().parents[1]
CASES = [
    ("read", "GET", None),
    ("head", "HEAD", None),
    ("fresh", "GET", '"guide-v1"'),
    ("stale", "GET", '"guide-v0"'),
]
BODY = b"HTTP field guide"
TAG = b'"guide-v1"'


class Endpoint(QuicConnectionProtocol):
    def __init__(self, *args, **kw):
        super().__init__(*args, **kw)
        self.http = H3Connection(self._quic)
        self.alpn = None
        self.pending = {}

    def quic_event_received(self, event):
        if isinstance(event, ConnectionTerminated):
            for fut, _, _ in self.pending.values():
                if not fut.done():
                    fut.set_exception(ConnectionError(event.reason_phrase))
            return
        if isinstance(event, HandshakeCompleted):
            self.alpn = event.alpn_protocol
        for item in self.http.handle_event(event):
            if isinstance(item, (HeadersReceived, DataReceived)):
                self.receive(item)


class Guide(Endpoint):
    def receive(self, item):
        if not isinstance(item, HeadersReceived):
            return
        h = dict(item.headers)
        method = h.get(b":method")
        valid = h.get(b":path") == b"/guide" and method in [b"GET", b"HEAD"]
        if not valid:
            self.http.send_headers(
                item.stream_id, [(b":status", b"404")], end_stream=True
            )
            return
        current = h.get(b"if-none-match") == TAG
        code = b"304" if current else b"200"
        fields = [
            (b":status", code),
            (b"etag", TAG),
            (b"cache-control", b"public, max-age=60"),
        ]
        if not current and method != b"HEAD":
            fields.append((b"content-length", str(len(BODY)).encode()))
        send_body = not current and method == b"GET"
        self.http.send_headers(item.stream_id, fields, end_stream=not send_body)
        if send_body:
            self.http.send_data(item.stream_id, BODY, end_stream=True)


class Reader(Endpoint):
    def request(self, method, tag):
        stream = self._quic.get_next_available_stream_id()
        fields = [
            (b":method", method.encode()),
            (b":scheme", b"https"),
            (b":authority", b"localhost"),
            (b":path", b"/guide"),
        ]
        if tag:
            fields.append((b"if-none-match", tag.encode()))
        fut = asyncio.get_running_loop().create_future()
        self.pending[stream] = (fut, {}, bytearray())
        self.http.send_headers(stream, fields, end_stream=True)
        self.transmit()
        return fut

    def receive(self, item):
        fut, h, buf = self.pending[item.stream_id]
        if isinstance(item, HeadersReceived):
            h.update({k.decode(): v.decode() for k, v in item.headers})
        else:
            buf.extend(item.data)
        if item.stream_ended and not fut.done():
            fut.set_result(
                dict(
                    stream=item.stream_id,
                    status=int(h.pop(":status")),
                    headers=h,
                    body=buf.decode(),
                )
            )


async def exchange(folder):
    cert = str(folder / "cert.pem")
    key = str(folder / "key.pem")
    subprocess.run(
        [
            "openssl",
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
            "subjectAltName=DNS:localhost",
            "-keyout",
            key,
            "-out",
            cert,
        ],
        check=True,
        capture_output=True,
    )
    cfg = QuicConfiguration(is_client=False, alpn_protocols=H3_ALPN)
    cfg.load_cert_chain(cert, key)
    server = await serve("127.0.0.1", 0, configuration=cfg, create_protocol=Guide)
    try:
        port = server._transport.get_extra_info("sockname")[1]
        client = QuicConfiguration(
            is_client=True, alpn_protocols=H3_ALPN, cafile=cert, server_name="localhost"
        )
        async with connect(
            "127.0.0.1", port, configuration=client, create_protocol=Reader
        ) as endpoint:
            replies = await asyncio.gather(
                *(endpoint.request(m, v) for _, m, v in CASES)
            )
            if endpoint.alpn != "h3":
                raise ValueError("Expected negotiated HTTP/3")
            return replies
    finally:
        server.close()


def select(reply):
    return [
        reply["status"],
        reply["body"],
        *[reply["headers"].get(k) for k in ["etag", "cache-control", "content-length"]],
    ]


def compare(replies, reference):
    rows = []
    if len({x["stream"] for x in replies}) != 4:
        raise ValueError("Expected four streams")
    for (name, _, _), reply in zip(CASES, replies, strict=True):
        refs = next(s["runs"] for s in reference["results"] if s["id"] == name)
        if [r["version"] for r in refs] != ["1.1", "2.0"]:
            raise ValueError("Missing control")
        for run in refs:
            control = select(run["trace"]["client"])
            # Our H3 fixture leaves out optional representation length for HEAD.
            if name == "head":
                if control[-1] != "16":
                    raise ValueError("Unexpected reference length")
                control[-1] = None
            if not run["pass"] or control != select(reply):
                raise ValueError("Unexpected response for " + name)
        rows.append(dict(scenario=name, compared_versions=["1.1", "2.0"], **reply))
    return {"negotiated": "h3", "transport": "QUIC over loopback UDP", "results": rows}


if __name__ == "__main__":
    import argparse

    p = argparse.ArgumentParser()
    p.add_argument("--record", action="store_true")
    args = p.parse_args()
    with TemporaryDirectory() as tmp:
        replies = asyncio.run(asyncio.wait_for(exchange(Path(tmp)), timeout=12))
    result = compare(replies, json.loads((ROOT / "reports/trace.json").read_text()))
    dest = ROOT / "reports/http3.json"
    if args.record:
        dest.write_text(json.dumps(result, indent=2) + "\n")
    if json.loads(dest.read_text()) != result:
        raise SystemExit("Capture differs")
    print("HTTP/3 checked 4 cases on streams", [r["stream"] for r in replies])
