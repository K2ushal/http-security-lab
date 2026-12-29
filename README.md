# HTTP Security Lab

[Live HTTP/3, browser cache and session study](docs/live.md) · [Recorded QUIC results](reports/http3.json)

**Can HTTP/1.1 and HTTP/2 agree on the same wrong answer?**

The original regression suite missed one controlled change because every observation agreed and the expected media type was absent from the test. Adding a separate media-type check caught it. This is a measured gap in the lab's test coverage.

| Check | Edited pairs flagged | Clean pairs flagged |
| --- | ---: | ---: |
| Compare client responses across protocols | 12 / 36 | 0 / 12 |
| Original combined suite | 35 / 36 | 0 / 12 |
| Revised suite | 36 / 36 | 0 / 12 |

The 36 edits are synthetic changes to recorded data, not live vulnerabilities. The three variants per scenario are related. These results apply only to these fixtures.

[Assessment report](docs/review.md) · [Measured comparison](reports/comparison.md) · [Reproduction code](src/study.mjs)

## Review eight cases yourself

[Download the project ZIP](https://github.com/K2ushal/http-security-lab/archive/refs/heads/main.zip), extract it and open **reports/review.html**. Select an impact and a decisive field, explain your reasoning and compare it with the clean records. Export your notes before closing the tab. The viewer works offline.

![Offline case review with paired observations and an impact rubric](docs/review.png)

## Browser experiment

**Can two requests both return HTTP 200 while only one page can read the response?**

Yes. In a local Chromium experiment, the server finished both requests with 200. The allowed page read the text. The other page received a JavaScript `TypeError`. The browser enforced a sharing policy after the server returned its response.

This lab separates three questions. What did the proxy receive? What did the origin see? What was the client able to read?

[Experiment notes](docs/experiment.md) · [Raw traces](reports/trace.json) · [Test cases](src/scenarios.mjs) · [Walkthrough](docs/walkthrough.md)

![Trace explorer showing an HTTP/2 request translated into HTTP/1.1 at the proxy](docs/explorer.png)

## Try the trace explorer

Download the repository as a ZIP, extract it and open **reports/index.html** locally. Everything needed for the viewer is in that single file. GitHub's file preview shows its source.

1. Choose **No cross-origin grant**. Compare it with **Explicit origin grant**. Look at the status, body and response headers.
2. Switch between **HTTP/2** and **HTTP/1.1**. Look for the incoming authority and the outbound Host field.
3. Compare **Missing identity**, **Insufficient permission** and **Private response**. Expand the checks to see what the experiment requires beyond a status code.

## Results from the included run

| Measurement | Result |
| --- | --- |
| Fixed scenarios | 12 |
| Client exchanges | 24 across HTTP/1.1 and HTTP/2 |
| Checks across all exchanges | 324 passed |
| Matching selected response fields, bodies and statuses | 12 of 12 pairs |
| Automated Node tests | 28 passed, including 7 negative controls and 6 comparison tests |
| Separate Chromium experiment | Both responses returned 200. One was readable by the requesting page. |

The checks repeat across scenarios. This is a small regression suite, not a count of distinct vulnerabilities or a security certification.

## Reproduce locally

Use Node.js 22 or 24, npm and OpenSSL 3 on your PATH. The core lab uses Node's standard library. No npm install, accounts, API keys or external targets are required. The recorded run used Node.js 24.24.0 and OpenSSL 3.5.10 on Linux.

```sh
npm run verify
```

This runs the tests, then regenerates results in memory and compares the generated reports with the committed files. A failed check or stale report returns a nonzero exit code. To deliberately refresh the reports after editing a scenario, run `npm run lab` and review the diff. Use `npm test` for the Node tests alone.

Optional container verification with Docker installed:

```sh
docker build -t http-security-lab .
docker run --rm --network none http-security-lab
```

The image build downloads its base image and OpenSSL. Verification uses loopback only. The image does not run the optional browser tests.

### Browser tests

Use Python 3.10+ in a virtual environment. The tests use system Chromium if installed, otherwise Playwright's Chromium.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/viewer.py
python tests/review.py
python tests/browser_policy.py
```

The case review test verifies scoring, corrections and note export. The viewer test checks filtering, navigation, protocol selection and horizontal overflow at 1366px and 390px. The policy test launches three local origins and compares what the server completed with what Chromium exposed to JavaScript.

## Design

```mermaid
flowchart TD
    A["Fixed scenarios"] --> B["Node client"]
    B -->|"TLS with HTTP/1.1 or HTTP/2"| C["Local reverse proxy"]
    C -->|"HTTP/1.1"| D["Local document service"]
    C --> E["Trace collector"]
    D --> E
    B --> E
    E --> F["Expected outcomes and paired comparisons"]
    F --> G["Offline viewer and JSON report"]
```

- [Transport](src/transport.mjs) binds temporary ports to IPv4 loopback, negotiates TLS, and forwards a small allowlist of request fields to a fixed local destination. The client trusts only the temporary lab certificate for these requests.
- [Origin](src/origin.mjs) serves a fixed guide, editorial notes and topic labels. Role labels simulate authorisation decisions. They have no value as credentials.
- [Checks](src/checks.mjs) compare observations with explicit expectations, then compare the two client responses. Agreement alone could hide a shared mistake.
- [Negative controls](tests/lab.test.mjs) alter copies of observations to verify that the checks catch known regressions.
- [Browser experiment](tests/browser_policy.py) uses a separate local HTTP fixture to isolate browser behaviour from transport translation.

## Scope

Use these fixtures locally. The proxy has no user-supplied destination. The core two-protocol study has no public listener, scanner, external identity provider, shared proxy cache or packet capture. An optional independent fixture adds HTTP/3, and a separate browser trial measures cache reuse and session expiry. The report contains selected application-level fields. The experiment does not assess third-party servers or claim full RFC compliance.
