# Follow one request

Start with the **Headers without a body** scenario. Predict the status, the value of Content-Length and the bytes that the client will read.

1. In [scenarios.mjs](../src/scenarios.mjs), find the case named `head`. Its expected values are written separately from the server.
2. In [transport.mjs](../src/transport.mjs), follow `withLab` to `viaH2`. ALPN selects the application protocol during TLS negotiation. The edge records which version actually arrived.
3. The edge opens a separate HTTP/1.1 connection to the origin. A request identifier ties those observations together in memory.
4. In [origin.mjs](../src/origin.mjs), the service calculates the text length. Node handles HEAD semantics and suppresses the body.
5. In [checks.mjs](../src/checks.mjs), find the separate comparisons for status, body and response fields. In the viewer, expand the recorded trace and locate both responses.
6. In [lab.test.mjs](../tests/lab.test.mjs), the HEAD test compares the advertised size with the bytes of the GET body. This catches a stale expected length after a content edit.

## Three exercises

- **Reason about bytes.** Change the guide in a local copy to include a non-ASCII character. Predict the difference between JavaScript string length and UTF-8 byte length. Run the tests before updating any expected result.
- **Reason about access.** Compare the guest, reader and editor traces. Explain why the first two deny access with different statuses and why a successful private response still carries a cache restriction.
- **Reason about evidence.** Look at the two cross-origin cases without opening the browser test. Write down what the Node results establish. Then run the browser test and identify the extra evidence it supplies.

## Reproduction checklist

Record your Node, OpenSSL and browser versions. Save the exact test output alongside any changes. Inspect a diff before accepting a new report. If a case fails, locate the first divergent observation at the incoming proxy, origin request, upstream response or final client. Keep unexpected results and explain their cause before changing expectations.
