# Results from real runs

Every figure here comes from a saved report in [`samples/`](samples/), unedited, with a provenance
file saying which workflow run, commit and command produced it. All runs used GitHub's Linux
runners.

All resource figures are `simulateTransaction` estimates, not metered on-ledger costs.

## A third-party token, 29 → 30

OpenZeppelin's pausable fungible token (stellar-contracts v0.8.0), 18 calls covering transfers,
allowances, mint, burn, pause and four refusals: `SAME` on every one.
[Report](samples/openzeppelin-token-29-to-30.report.md) ·
[how to repeat it, noise between runs and what is not covered](../examples/openzeppelin-token/README.md).

## The bundled contracts

Four small contracts written for this repository ([`examples/`](../examples/)), 5 calls. They show
that the tool works and that a cost shift shows up. They are too small to say anything about your
contract.

| Scenario | 27 → 28 instructions | 28 → 29 instructions | 29 → 30 instructions |
| --- | --- | --- | --- |
| say-hello | 360010 → 336076 (-6.6%) | 336076 → 331176 (-1.5%) | 331176 → 331176 |
| increment-counter | 368190 → 338842 (-8.0%) | 338842 → 333954 (-1.4%) | 333954 → 333954 |
| read-counter | 362598 → 331274 (-8.6%) | 331274 → 325386 (-1.8%) | 325386 → 325386 |
| sum-to-1000 | 342106 → 311611 (-8.9%) | 311611 → 306731 (-1.6%) | 306731 → 306731 |
| restricted-call | 344204 → 324317 (-5.8%) | 324317 → 319423 (-1.5%) | 319423 → 319423 |
| Verdict | `COSTS_CHANGED` | `SAME` (under 5%) | `SAME` |

Reports: [27 → 28](samples/27-to-28.report.md) · [28 → 29](samples/28-to-29.report.md) ·
[29 → 30](samples/29-to-30.report.md).

- Return values and events were the same across each pair.
- From 27 to 28 the minimum resource fee moved by 0.1% to 0.2%.
- The protocol 28 figures are the same in two reports taken on different image builds, and so are
  the protocol 29 figures. The 27 → 28 and 28 → 29 runs were each repeated with identical numbers.
- The 27 → 28 drop is about the same size in very different calls, which suggests a change in the
  fixed cost of a call. That is a guess; it has not been traced
  ([#17](https://github.com/stellarbrief/upgrade-preflight/issues/17)).

## A rehearsal, 29 → 30

One network, upgraded while running, with the bundled app check. The check used
`@stellar/stellar-sdk` 17.2.1, the version this repository locked then.
[Report](samples/rehearsal-29-to-30.report.md).

| | Protocol 29 | Protocol 30 |
| --- | --- | --- |
| Contract data still there | yes | yes |
| Ledger read and decoded | yes | no: `unknown enum value 3` |
| Verdict | | `BROKE` |

The contract call kept working, so a test of the contract alone would have passed. With SDK 17.5.0,
which the repository uses now, the same check passes on both
([run 52549271881](https://github.com/stellarbrief/upgrade-preflight/actions/runs/52549271881);
GitHub keeps that run's files for 30 days).

## The image decides what you can test

The `stellar-core` version inside a `stellar/quickstart` image decides which protocols it can run,
and `latest` moves. On 2026-10-06 `latest` was republished; after that, protocol 27 stopped running
on it (the first contract upload failed with a host error) while 28 and 29 ran fine. The 27 → 28
figures come from the image `latest` pointed to before that (`v672-b1475.1-latest`). The cause
inside the image has not been investigated.

Use `--image` (CLI) or the `image` input (Action) to choose a tag. The report records it.
