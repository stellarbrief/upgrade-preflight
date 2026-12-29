# Architecture

## The problem

Testnet upgrades a short time before Mainnet. In that window a developer needs to know whether
their contracts behave and cost the same on the new protocol, and whether the software around
them still works. The [README](../README.md#why-it-exists) has the background and what else
exists.

## The approach

`upgrade-preflight` runs the *same* set of scenarios (contract calls) against two real local
networks — one on the baseline protocol version, one on the target — using
[`stellar/quickstart`](https://github.com/stellar/quickstart)'s `--local` mode, then diffs the
captured results. The networks are real (a real `stellar-core` + `stellar-rpc` stack, nothing
mocked). Return values, events, errors, resources and fees all come from the RPC's
`simulateTransaction`, so costs are simulation estimates, not metered on-ledger costs. A scenario
marked `submit: true` is also submitted afterwards, so that later scenarios see its state change.

**Identities.** `run` makes one set of account keypairs and gives it to both networks, and deploys
each contract with a salt taken from its place in the config. So an account or contract has the same
address on both, and anything ordered by address, such as a map keyed by accounts, is ordered the
same way. The keypairs are new on every run and are never written anywhere.

**Identity normalization.** Before diffing, `src/sdk/normalize.ts` replaces contract and account
identities in raw event XDR, return values and error text with placeholders derived from the name in
the config, so reports show names, not one run's random addresses. It was added when the first real
27 to 28 run reported every scenario as changed (`src/sdk/normalize.test.ts` uses those events).

## Module map

```
src/config/    preflight.config.yml schema (zod) + YAML loader
src/network/   the stellar/quickstart Docker driver: start, health-check, stop, and upgrading a
               running network (upgrade.ts)
src/sdk/       thin wrappers around @stellar/stellar-sdk: account funding, arg encoding,
               contract deployment, transaction simulation + resource extraction
src/runner/    orchestrates one full run against one protocol version: fund accounts,
               deploy contracts, execute every scenario, tear the network down in a `finally`
               block (a killed process can still leave its container running)
src/diff/      pure functions: given two ScenarioResult sets, produce verdicts and deltas
src/rehearse/  runs a user's command before and after upgrading one running network
src/report/    Markdown + JSON renderers over a RunDiff or a Rehearsal
src/cli/       the `upgrade-preflight` command line entry point
action/        a composite GitHub Action wrapping the CLI
```

The `diff` and `report` modules take no dependency on the network or SDK modules at all — they
operate purely on the `ScenarioResult`/`RunDiff` data shapes in `src/diff/types.ts`. This is
deliberate: it's what makes the diff logic exhaustively unit-testable without Docker (see
`src/diff/engine.test.ts`), and it's the boundary a contributor adding a new network backend
(see [ADDING_A_NETWORK_BACKEND.md](ADDING_A_NETWORK_BACKEND.md)) needs to produce results for.

## Two ways to ask the question

`run` compares two separate fresh networks, one per protocol, and diffs what each scenario
returns and costs. `rehearse` keeps one network and upgrades it while it is running, then asks
whether the user's own check still passes. The first measures differences between protocols; the
second finds what stops working across the change itself, including in software that is not a
contract. See [REHEARSE.md](REHEARSE.md).

`rehearse` reads the ledger's protocol from `stellar-core` and the latest ledger number from RPC
and Horizon as plain JSON. It decodes no ledger XDR itself, so it does not depend on this tool's
own Stellar SDK knowing the newer protocol.

## Verdicts

Each scenario gets one of six verdicts, and the overall run takes the worst of all of them
(severity order: `SAME` < `COSTS_CHANGED` < `UNEXPECTED` < `BEHAVIOR_CHANGED` < `BROKE` <
`ERROR`):

| Verdict | Meaning |
| --- | --- |
| `SAME` | Same behavior, resource usage within threshold (default 5%, overridable per scenario). |
| `COSTS_CHANGED` | Same behavior, but CPU instructions, ledger I/O, or `minResourceFee` moved beyond the threshold. |
| `UNEXPECTED` | The protocols agree, but the scenario did not do what its `expected` setting says, on one or both. |
| `BEHAVIOR_CHANGED` | Different return value or emitted events, or the two versions failed with different errors. |
| `BROKE` | Passed on baseline, failed on target. This includes a contract the target protocol will not deploy and a submitted transaction that fails only there. |
| `ERROR` | There is no result to compare: the network did not answer, or the baseline refused the deployment or transaction too. It says nothing about the effect of the upgrade. |

Two behavior choices worth knowing about, since they're not obvious from the verdict names
alone:

- **A cost delta exactly at the threshold is `SAME`, not `COSTS_CHANGED`** — the check is
  "strictly greater than," so a 5% threshold treats a +5.0% change as still within bounds. See
  `src/diff/engine.test.ts`'s "exactly the threshold" tests.
- **When both versions fail, matching errors count as `SAME`** — the reasoning is that a
  contract failing identically on both protocols is *consistent* behavior, even though it's a
  failure; only a *change* in behavior (including which error occurs) is reported as
  `BEHAVIOR_CHANGED`. Agreement is not health, though: give a scenario `expected` and a failure
  you did not intend is reported as `UNEXPECTED` instead. `expected` only turns `SAME` or
  `COSTS_CHANGED` into `UNEXPECTED`; the other verdicts already fail the run and say more.

## What this tool does not prove

It checks authorization only where a scenario asks. A call is simulated in the RPC server's
recording mode, which records the signatures a call would need and approves them all. For a scenario
with `signers`, `src/sdk/auth.ts` signs what was recorded with those accounts and the call is
simulated again in enforce mode, where a missing signature refuses it. Contracts that check their
own signatures are not covered. A contract's own permission checks (comparing a caller with a stored
owner, for example) are ordinary code and are tested either way.

Every report explicitly states the scenario count and that untested code paths are not
covered. `upgrade-preflight` can only tell you about the exact function calls you gave it
scenarios for — it is not a fuzzer, a formal verifier, or a substitute for your own test suite.
