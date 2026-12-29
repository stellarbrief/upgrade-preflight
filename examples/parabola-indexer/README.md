# A real indexer, across the protocol 30 upgrade

The other rehearsal example is a script written for this repository. This one runs code that is
not ours: the Stellar indexer of [Parabola](https://github.com/ASCTP/parabola) (MIT), which
follows USDC transfers between Stellar and another chain.

It is a known break. Protocol 30 changed the ledger header, and the Stellar SDK version Parabola
used could not read it. Its maintainers found that on 23 November 2026, the day Mainnet upgraded
([issue](https://github.com/ASCTP/parabola/issues/44)), and fixed it the same day. The question here
is whether a rehearsal shows it on a local network.

Parabola's maintainers did not take part in this, and do not use or endorse this tool.

## What runs

| Name | Parabola commit | Stellar SDK | Known result |
| --- | --- | --- | --- |
| `broken` | `e4d7f06`, just before the fix | 16.2.0 | `BROKE` |
| `broken-with-new-sdk` | the same commit, built the same way | 17.4.0 | `PASSED` |
| `fixed` | `ebfad9f`, the fix | 17.4.0 | `PASSED` |

The middle one separates the SDK from the rest of the fix, which also changed a type annotation.

The [**Real app rehearsal**](../../.github/workflows/real-app.yml) workflow runs all three and
fails unless each gives that result, and unless the broken one fails with the same error the
maintainers reported.

All three gave that result in
[run 52569542003](https://github.com/stellarbrief/upgrade-preflight/actions/runs/52569542003) on
29 December 2026. The [reports](../../docs/RESULTS.md#a-third-party-indexer-that-broke-29--30) are
saved unedited.

## What the check does

[`check.mjs`](check.mjs) calls Parabola's `syncStellarBurns` from its own build, unmodified:

1. Before the upgrade it indexes the first ledgers and saves its position to a file.
2. After the upgrade it loads that position and continues from the next ledger, as a live indexer
   would.

It then confirms that the indexer resumed at the right ledger and reached one closed on the new
protocol.

Two things around it are ours:

- **An https relay.** The indexer refuses plain `http`, which is all the local network speaks. The
  relay passes requests and responses through unchanged.
- **One made-up transfer** waiting to be matched, so the indexer has a reason to read events.

## What this does not cover

- No USDC bridge contract exists on the local network, so no transfer is ever matched. This tests
  reading ledgers, asking for events and resuming, not moving money.
- Both versions were already public when this was written. It shows that a rehearsal would have
  caught the break, not that one did.
- Everything in [What it does not prove](../../docs/REHEARSE.md#what-it-does-not-prove).
