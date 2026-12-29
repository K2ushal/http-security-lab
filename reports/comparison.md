# Measured comparison

Each column has 12 cases. A flag means that a check detected a difference. Only the clean column contains unedited observations.

| Check | Clean | Both hops, both protocols | Client only, both protocols | HTTP/2 client only | Changed cases flagged |
| --- | ---: | ---: | ---: | ---: | ---: |
| Expected status only | 0 | 1 | 1 | 1 | 3 / 36 |
| Protocol agreement | 0 | 0 | 0 | 12 | 12 / 36 |
| Proxy fidelity | 0 | 0 | 12 | 12 | 24 / 36 |
| Application contract | 0 | 11 | 11 | 11 | 33 / 36 |
| Original checks together | 0 | 11 | 12 | 12 | 35 / 36 |
| With media-type requirement | 0 | 12 | 12 | 12 | 36 / 36 |

## Changed cases missed by the original checks

- method / shared / content-type

Flags describe this fixed data set. They do not measure detection rates for other software. See the [method and interpretation](../docs/review.md).
