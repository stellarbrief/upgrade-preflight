# Results from real runs

Unless a section says otherwise, every figure here comes from a saved report in
[`samples/`](samples/), unedited, with a provenance
file saying which workflow run, commit and command produced it. All runs used GitHub's Linux
runners.

All resource figures are `simulateTransaction` estimates, not metered on-ledger costs. Stellar RPC
adds a safety margin to the instruction count: the larger of 4% or 50,000
([source](https://github.com/stellar/rs-soroban-env/blob/main/soroban-simulation/src/simulation.rs)).
On a small contract that margin is a big part of the number, so percentages look smaller than the
real change. For example, `sum-to-1000` below fell 8.9% from protocol 27 to 28 as reported, and
about 10.4% with the margin taken out.

## A third-party indexer that broke, 29 → 30

[Parabola](https://github.com/ASCTP/parabola) follows USDC transfers on Stellar. Its indexer stopped
working when protocol 30 arrived, because its Stellar SDK could not read the new ledger header
([its own report](https://github.com/ASCTP/parabola/issues/44)). Its real code, unmodified, was
rehearsed on a local network. It saves its position on protocol 29 and resumes on 30.

| Version | Stellar SDK | Protocol 29 | Protocol 30 | Verdict |
| --- | --- | --- | --- | --- |
| Just before the fix ([report](samples/parabola-broken-29-to-30.report.md)) | 16.2.0 | indexed | `unknown StellarValueType member for value 3` | `BROKE` |
| The same commit, only the SDK replaced ([report](samples/parabola-broken-with-new-sdk-29-to-30.report.md)) | 17.4.0 | indexed | resumed and indexed | `PASSED` |
| With the fix ([report](samples/parabola-fixed-29-to-30.report.md)) | 17.4.0 | indexed | resumed and indexed | `PASSED` |

The error is the one its maintainers reported, and replacing the SDK alone removes it. So this
rehearsal, run before the upgrade, would have shown the break. It was made afterwards, on a version
already known to be broken, and its maintainers were not involved.
[What runs and what it does not cover](../examples/parabola-indexer/README.md).

## A Python app, 29 → 30

[A small app](../examples/rehearse-python/README.md) that reads events and decodes a ledger, run with
three releases of the Python SDK in
[run 53141108330](https://github.com/stellarbrief/upgrade-preflight/actions/runs/53141108330).
GitHub keeps that run's report files for 30 days.

| `stellar-sdk` | Protocol 29 | Protocol 30 | Verdict |
| --- | --- | --- | --- |
| 16.1.0 | could not read events | not reached | `ERROR` |
| 16.1.1 | passed | `3 is not a valid StellarValueType` | `BROKE` |
| 17.0.0 | passed | passed | `PASSED` |

The app is this project's own. The 16.1.0 failure comes from the new RPC server, not from the
protocol, which is why the rehearsal reports it as `ERROR`.

## A third-party token, 29 → 30

OpenZeppelin's pausable fungible token (stellar-contracts v0.8.0), 20 calls covering transfers,
allowances, mint, burn, pause, the owner's signature and five refusals: `SAME` on every one.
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

## The Action, from a separate repository

[upgrade-preflight-example](https://github.com/stellarbrief/upgrade-preflight-example) is a small Go app
that uses the Action the way any other repository would. It belongs to this project, so it shows
that the Action works elsewhere, not that someone else uses it.

| Job in [run 52574155668](https://github.com/stellarbrief/upgrade-preflight-example/actions/runs/52574155668) | 29 → 30 |
| --- | --- |
| The app, with Stellar's Go SDK 0.9.0 | `PASSED` |
| The same app, with Go SDK 0.7.3 | `BROKE`: it could not decode a ledger, and the Action failed the step |
| Two calls to a counter contract | `SAME` |

The ledger format change was not only a JavaScript problem: Go SDK 0.7.3 cannot read protocol 30
ledgers either, and 0.8.0 is the first version that defines the new format. Only 0.7.3 and 0.9.0
were run. These reports are in the run's summary, not saved in `samples/`.

## The image decides what you can test

The `stellar-core` version inside a `stellar/quickstart` image decides which protocols it can run,
and `latest` moves. On 2026-10-06 `latest` was republished; after that, protocol 27 stopped running
on it (the first contract upload failed with a host error) while 28 and 29 ran fine. The 27 → 28
figures come from the image `latest` pointed to before that (`v672-b1475.1-latest`). The cause
inside the image has not been investigated.

Use `--image` (CLI) or the `image` input (Action) to choose a tag. The report records it.
