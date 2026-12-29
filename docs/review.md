# Assessment report · When both protocols agree

**Scope** · The lab's own regression checks and eight offline evidence exercises. There were no external targets. The only confirmed defect reported here concerns coverage in the original lab tests.

## Executive summary

Two versions of a service can agree on an incorrect result. To measure this, the study took 12 pairs of locally recorded HTTP exchanges and edited response copies in memory. A comparison of the two clients flagged 12 of 36 edited pairs. The original combined suite flagged 35. One shared media-type change was invisible to the original checks. Adding the missing requirement detected that change and left all 12 clean pairs unflagged.

[Measured table](../reports/comparison.md) · [Row-level results](../reports/comparison.json) · [Source](../src/study.mjs) · [Tests](../tests/study.test.mjs)

## Design and controls

The unit of analysis is a pair of exchanges for the same scenario. Each pair includes one HTTP/1.1 client and one HTTP/2 client. The baseline is produced by the [transport experiment](experiment.md).

| Group | Intervention after capture | Number of pairs |
| --- | --- | ---: |
| Clean | Keep both exchanges unchanged | 12 |
| Shared | Edit the same property at both observation points on both paths | 12 |
| Edge, both | Edit only the two client records | 12 |
| Edge, HTTP/2 | Edit only the HTTP/2 client record | 12 |

Every scenario has one predetermined field change. The study repeats it at three placements. A change to a stored object represents a hypothetical observation, not a packet, live server failure or independently discovered exploit. The records describe parsed values and selected fields only.

### What the comparisons tell us

- **Status alone** flags three changes because only one scenario has its status edited.
- **Protocol agreement** flags only changes applied to a single client. It cannot decide whether two identical results meet a business rule.
- **Proxy fidelity** compares upstream and client responses within each path. It detects the 24 client-only changes but cannot catch shared changes.
- **Application contract** checks the declared scenario expectations. It detects 33 edits. The omitted media type accounts for the remaining three.
- **Combined checks** recover two of those three because they also compare observations across hops. A shared error still passes.
- **Revised checks** require the lab's declared plain-text UTF-8 representation on all captured responses. This is specific to this teaching service. Other HTTP services may legitimately use different media types.

## Finding QA-01 · Missing response requirement

**Impact** · Limited assurance gap. The original suite could approve an output that contradicted this lab's response format. No user harm, browser execution or external exposure was demonstrated.

**Evidence** · In the method fixture, the original upstream and client responses are 405 with a plain-text content type. The shared fixture changes all four observed media types to text/html. The original expected status, body and Allow still match. The responses remain identical to one another. Consult the method/shared row in the comparison JSON.

**Cause** · The original assertion list specified the method response's Allow field but omitted its media type. Cross-checks were relative to another observation rather than to this independent rule.

**Correction and retest** · The added check compares observed media types against the lab rule, without reading variant labels. The original measurements remain visible for comparison. A separate test removes the media type from a different scenario to verify the check is independent of the original edit. The build fails on a missed seeded change or a flagged clean pair.

**Residual uncertainty** · These data are purposefully constructed and the new rule was selected after observing the miss. There is no held-out accuracy estimate. The 36 cases are correlated, and success on them does not demonstrate completeness or a real-world detection rate.

## Practice review

Open reports/review.html locally before reading the implementation. Each case supplies a requirement and two observations per protocol. Record a decision, the field supporting it, and one thing the available evidence cannot establish. Two of the eight cases satisfy the stated rule. No case requires sending network traffic.

The impact scale is local to the exercise. Material means the hypothetical record contradicts a rule guarding private content or storage. Limited means another requirement fails. Clear means the stated rule is met. These categories are not CVSS ratings. After submission, the viewer supplies a reference explanation, follow-up and the original clean records. These references are comparisons with the baseline, not evidence of fixes applied to external systems. Notes are self-assessed and remain in the tab until export or reload.
