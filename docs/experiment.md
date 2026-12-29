# Experiment record

## Question

When a TLS proxy accepts HTTP/1.1 and HTTP/2 but uses HTTP/1.1 upstream, does changing the incoming protocol change the application's decision?

**Prediction.** For each fixture, method, path and selected request fields should survive translation. The origin's response and the final client's status, selected response fields and text should agree. The two client versions should also agree with each other.

## Method

Each run creates a short-lived certificate, loads it into memory and deletes the temporary files. The client negotiates one protocol per connection. The proxy reads a scenario identifier and records a parsed request, then issues a new request to a loopback origin. It copies only the fixture fields. The origin records its request separately. The proxy records the upstream reply and the client records its own reply.

The suite performs one exchange per case per protocol in fixed order. It checks observed protocol versions rather than trusting the client's selection. The report replaces temporary ports with labels and excludes dates, connection fields, trace identifiers and private key material. The JSON stores field names in lower case as exposed by Node.

## Observations

| Fixture | HTTP/1.1 | HTTP/2 | What the test establishes |
| --- | ---: | ---: | --- |
| read | 200 | 200 | The 16-byte guide has a validator and a public cache policy. |
| head | 200 | 200 | The advertised length is 16 but the body is empty. |
| fresh | 304 | 304 | An exact matching validator yields no body. |
| stale | 200 | 200 | An old validator receives the current guide. |
| guest | 401 | 401 | Missing identity produces a challenge. |
| member | 403 | 403 | A reader has insufficient permission. |
| editor | 200 | 200 | An editor receives notes with private, no-store. |
| preflight | 204 | 204 | An allowed OPTIONS fixture receives the configured grant. |
| other | 200 | 200 | No matching cross-origin grant is present. |
| allowed | 200 | 200 | The response explicitly grants access to the reader origin. |
| query | 200 | 200 | Both labels survive translation in order. |
| method | 405 | 405 | The guide rejects POST and lists the supported methods. |

All 12 pairs agreed. HTTP/2 exposed pseudo-headers at the edge, while the origin received a new HTTP/1.1 Host field. The hostname and port identify the new destination. These differences were outside the equality check for application decisions.

### Why a second experiment was necessary

Node clients read both public guide responses. A server trace alone cannot establish what a browser exposes to a page. The optional browser fixture therefore hosts two empty pages and a document at three different loopback ports. The same origin handler grants access to exactly one reader origin. Each page makes a simple cross-origin GET in a separate browser context.

| Reader | Server finish event | Chromium 143.0.7499.0 result |
| --- | --- | --- |
| Allowed | 200 | HTTP field guide |
| Other | 200 | TypeError |

The paired observation matters because a TypeError alone can have several causes. In this controlled comparison the requests reached the same document service, and the reader origins had different grants. CORS controls browser sharing. Sensitive resources still need server-side authorisation. The browser fixture uses plain HTTP on loopback and bypasses the proxy so it cannot establish browser behaviour across the two TLS paths.

### Can a broken checker pass?

Seven negative controls change copies of recorded data, one property at a time. They cover loss of a cache directive, changed protocol negotiation, status, body, path, cross-origin permission and upstream response. Each test requires the particular named check to fail. The controls do not change live traffic.

## Limits and further work

- Node parses both sides. A shared implementation choice could affect all observations. A second independent HTTP implementation would improve confidence.
- The lab compares selected fields and text. It cannot establish wire-level equality, packet ordering or complete header preservation.
- The cache experiment checks one exact validator. A real cache's storage, freshness and eviction behaviour remain unmeasured.
- The browser test measures a simple GET. The scripted OPTIONS case checks response fields separately.
- One run per fixture provides no latency distribution, performance claim or production assurance.

## Standards and further reading

- [RFC 9110, HTTP semantics](https://www.rfc-editor.org/rfc/rfc9110.html) sections 9, 13 and 15 describe methods, preconditions and status codes.
- [RFC 9111, HTTP caching](https://www.rfc-editor.org/rfc/rfc9111.html) sections 4 and 5 cover reuse and Cache-Control directives.
- [RFC 9113, HTTP/2](https://www.rfc-editor.org/rfc/rfc9113.html#section-8.3) defines pseudo-header fields.
- [Fetch Standard, CORS protocol](https://fetch.spec.whatwg.org/#http-cors-protocol) describes browser response sharing.
