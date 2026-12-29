# What changes when the client and transport change?

The main experiment compares HTTP/1.1 and HTTP/2 through a Node proxy. Two separate measurements address questions that the Node client alone cannot answer. Everything runs on loopback. No browser profile, password or external server is needed.

## Four HTTP/3 streams

[Measured replies](../reports/http3.json) · [Implementation](../protocol/h3.py) · [Checks](../protocol/test_compare.py)

The independent Python fixture uses aioquic for both endpoints. It creates a temporary self-signed certificate, pins its trust locally, negotiates h3 and schedules four operations on one QUIC connection. The guide is a fixed local document. The Python server has no proxy or forwarding destination.

| Operation | Stream | HTTP/3 status | Bytes read | Difference from the Node controls |
| --- | ---: | ---: | ---: | --- |
| Read | 0 | 200 | 16 | None in the selected fields |
| Headers only | 4 | 200 | 0 | Representation length omitted |
| Current validator | 8 | 304 | 0 | None in the selected fields |
| Stale validator | 12 | 200 | 16 | None in the selected fields |

**Development observation.** The first local HEAD run advertised 16 bytes and sent no body. This client/server combination terminated the connection with a content-length mismatch. The Python fixture now omits that optional HEAD field. The comparator explicitly requires 16 on both Node controls and absence in the H3 fixture. It checks the status, body, validator and cache policy separately. A connection close now fails pending requests promptly.

The observation is specific to these two implementations and configurations. Because the server, client and topology changed together, it cannot establish that the protocol caused the difference. The JSON contains parsed responses, not captured network packets.

## Did the browser reuse a response?

[Session fixture](../tests/session_site.mjs) · [Chromium test](../tests/session_browser.py)

A separate Node HTTP/1.1 fixture issues a one-use random ticket through a local process pipe. A new Chromium context exchanges it for an HttpOnly cookie. The browser then reads two documents twice. A server-side virtual clock advances by 61 seconds before the final read. Only the cookie flow and expiry are under test. The ticket simulates a trusted sign-in. No password verification or production identity service is involved.

| Observation in Chromium 143.0.7499.0 | Result |
| --- | --- |
| First ticket exchange / repeated exchange | 204 / 401 |
| Public guide, two browser reads | Two successful bodies, one server read |
| Private notes, two browser reads | Two successful bodies, two server reads |
| Private notes after clock advance | Third server read, 401, empty body |
| Server TCP connections observed | One in the recorded run |

The server counters separate browser reuse from connection reuse. One TCP connection can carry several requests. Connection count is environment dependent and is not a pass criterion. The experiment does not claim a particular browser cache tier or shared-proxy behavior.

## Reproduce

From the repository root in a Python 3.12 virtual environment with Node 24 and OpenSSL 3 on PATH:

~~~sh
npm run verify
python -m pip install -r protocol/requirements.txt playwright
python -m playwright install chromium
python protocol/h3.py
python -m unittest discover -s protocol
python tests/session_browser.py
~~~

The H3 command checks the stored responses. Use its --record flag only when intentionally refreshing the reference. Browser tests prefer a system Chromium executable if available.

## Independent exercise

Before changing anything, write down the expected server counts if the guide is fetched with the browser's reload cache mode. In your own branch change only that request mode, rerun, and explain the observed counts. Show why the connection count cannot answer the same question. Preserve your prediction, changed test and results in a separate commit.
