# Upgrade Preflight

[![CI](https://github.com/stellarbrief/upgrade-preflight/actions/workflows/ci.yml/badge.svg)](https://github.com/stellarbrief/upgrade-preflight/actions/workflows/ci.yml)

**Upgrade a real Stellar network on your own machine, and find out whether your app and your
Soroban contracts still work afterwards.**

Upgrade Preflight is a command-line tool and GitHub Action. `rehearse` starts a local Stellar
network, runs your own check, upgrades that network to the next protocol while it is running, and
runs your check again. `run` makes the same contract calls on two protocol versions and compares
behavior and cost.

**[See it work in your browser](https://stellarbrief.github.io/playground/preflight/)**: pick a recorded
rehearsal and read what the app printed before and after the upgrade. Nothing to install.

[Why it exists](#why-it-exists) · [What makes it different](#what-makes-it-different) ·
[Who it is for](#who-it-is-for) · [Quickstart](#quickstart) · [See it work](https://stellarbrief.github.io/playground/preflight/) · [Results](docs/RESULTS.md) ·
[Limitations](#limitations) · [Roadmap](ROADMAP.md) · [Documentation](#documentation)

## Why it exists

Stellar changes its protocol several times a year. Mainnet took new protocols in January, May,
July and September 2026, and moved to Protocol 30 in November
([Stellar's upgrades page](https://stellar.org/protocol-upgrades)). Testnet goes first, and the
gap is short: for Protocol 30 the two votes were set twenty days apart.

An upgrade can affect you in two different ways.

**The software around the contract stops working.** Your contract can be fine while your backend,
indexer or script fails. Protocol 30 changed the format of the ledger header, and older SDK
versions cannot read it. That has been reported publicly, for example in
[arbiter-backend](https://github.com/Arbiter-xyz/arbiter-backend/issues/620),
[parabola](https://github.com/ASCTP/parabola/issues/44) and
[orbital_stellar](https://github.com/orbital-stellar/orbital_stellar/issues/1393). (These are
reports of the error, not users of this tool.) This repository hit it too: see
[the recorded rehearsal](docs/samples/rehearsal-29-to-30.report.md), where the contract's data is
intact after the upgrade and the check still fails.

**A contract behaves or costs differently.** The same call can use more or fewer resources, and so
cost a different fee. In [recorded runs](docs/RESULTS.md) of small example contracts, instruction
counts fell by 6% to 9% from protocol 27 to 28, with the same behavior.

## What it does

It answers two questions, with two commands.

| Command | Question | How it answers |
| --- | --- | --- |
| `rehearse` | Does my app still work across the upgrade itself? | Starts one local network, runs your setup, then **upgrades that network while it is running** and runs your own check before and after. |
| `run` | Do my contract calls behave and cost the same on the next protocol? | Starts two fresh local networks, one per version, makes the same calls on both, and compares return values, events, errors, resources and fees. |

`run` handles [contracts that call each other](docs/WRITING_SCENARIOS.md#giving-a-contract-another-contracts-address),
arguments that are [lists, maps, structs or enums](docs/WRITING_SCENARIOS.md#lists-maps-structs-and-enums),
and can [check who signed a call](docs/WRITING_SCENARIOS.md#checking-who-signs).

Both use [`stellar/quickstart`](https://github.com/stellar/quickstart): real `stellar-core`,
Stellar RPC and Horizon, nothing mocked. The tool makes no AI or LLM calls, and needs no account,
key or funds on any public network.

## What makes it different

**It runs your code, through the upgrade.** The check is your own command: your test suite, your
indexer reading a ledger, your script calling a contract, with the SDK version you really use. The
network it talks to already holds your contract and data when the protocol changes under it.

**It has been shown on a real break.** [Parabola](https://github.com/ASCTP/parabola)'s indexer stopped
working when protocol 30 arrived. Rehearsed on a local network, the version from before the fix
passes on 29 and fails on 30 with the same error its maintainers reported, and the fixed version
passes on both. [See the three reports](docs/RESULTS.md#a-third-party-indexer-that-broke-29--30).
This was done after the fact, without their involvement.

Other tools answer nearby questions, and some are the better choice:

| Tool | What it tells you | What it does not do | Choose it when |
| --- | --- | --- | --- |
| [Protocol Canary](https://github.com/StellarCanary/Protocol-Canary) | Whether a list of prepared checks (its own, or ones you write) passes for a protocol version: Stellar data formats, RPC answers and contract simulations. | Run your app, or upgrade a network. It reads from an RPC endpoint you give it and decodes with Stellar's Rust library. | You want a quick check without Docker, or to test exact data formats. |
| [Budget Gate](https://github.com/BudgetGate/soroban-budget-core) | Whether **your code change** made a contract call more expensive. | Start networks on two protocol versions for you. | You want a cost check on every pull request. |
| [Test snapshots](https://developers.stellar.org/docs/build/guides/testing/differential-tests-with-test-snapshots) in the Rust SDK | Whether your contract's behavior changed in its unit tests. | Use a real network with `stellar-core` and RPC. | Always; they are fast and need no network. |
| Testnet | How the real upgrade went. | Wait for you, or go back so you can try again. | Always, once it has upgraded. |
| **Upgrade Preflight** | Whether **your app** survives the upgrade, and whether **the protocol change** alters what your contract calls do and cost. | See [Limitations](#limitations). | You want to try the upgrade early, repeat it, and use your own code. |

## Who it is for

- **You run software that talks to Stellar** (a backend, indexer, wallet, bot or script), and want
  to know that it survives the upgrade. Use `rehearse`; your check can be written in any language.
- **You write or maintain a Soroban contract**, and want to know before a vote whether your calls
  still do what you expect and what they will cost. Use `run`.
- **You maintain a repository** and want a repeatable check in CI. Use the
  [GitHub Action](docs/CI_USAGE.md), which runs either command, and copy the
  [example repository](https://github.com/stellarbrief/upgrade-preflight-example).

It is not for validator operators: [upgrade-drill](https://github.com/stellarbrief/upgrade-drill)
is for rehearsing the vote itself. It is not a security audit.

## Quickstart

You need [Docker](https://docs.docker.com/get-docker/), Node.js 22.12 or newer, and git.

```bash
git clone https://github.com/stellarbrief/upgrade-preflight.git
cd upgrade-preflight
npm ci
npm run build
node dist/cli/index.js rehearse --from 29 --to 30 \
  --setup "node examples/rehearse/setup.mjs" \
  --check "node examples/rehearse/check.mjs"
```

This deploys an example contract, checks it, upgrades the network from protocol 29 to 30 and checks
again. The first run downloads the network image. A network can take several minutes to start on a
slow machine.

To compare the four bundled example contracts on two protocol versions instead:

```bash
node dist/cli/index.js run --from 29 --to 30
```

### With your own app

Give `rehearse` your own commands. `--setup` prepares the network once, for example by deploying
your contract. `--check` is anything that exits `0` when your app works:

```bash
node dist/cli/index.js rehearse --from 29 --to 30 \
  --setup "npm run deploy:local" \
  --check "npm test"
```

Replace both with your own commands. They must connect to the local network, whose address is in `STELLAR_RPC_URL` and
[other variables](docs/REHEARSE.md#what-your-commands-receive).

### With your own contract

Put this in `preflight.config.yml`, next to your compiled `.wasm`:

```yaml
contracts:
  - name: token
    wasm: ./token.wasm
    constructorArgs:
      - { type: account, value: owner }

accounts: [owner, alice]

scenarios:
  - name: owner-sends-to-alice
    contract: token
    function: transfer
    sourceAccount: owner
    args:
      - { type: account, value: owner }
      - { type: account, value: alice }
      - { type: i128, value: "100" }
    submit: true
    expected: { success: true }
```

Change the constructor and function arguments to match your contract, then run
`node dist/cli/index.js run --from 29 --to 30 --config path/to/preflight.config.yml`. All fields
are in [Writing scenarios](docs/WRITING_SCENARIOS.md).

## Reading the result

| Verdict | Meaning | Fails CI |
| --- | --- | --- |
| `SAME` | Same behavior; resources and fee within the threshold (5% unless you set one). | No |
| `COSTS_CHANGED` | Same behavior; resources or fee moved more than the threshold. | No |
| `UNEXPECTED` | The two versions agree, but not with what your `expected` says. | Yes |
| `BEHAVIOR_CHANGED` | A different return value, event or error, or a call that now succeeds. | Yes |
| `BROKE` | Worked on the old version, fails on the new one. | Yes |
| `ERROR` | The tool could not get an answer. It says nothing about the upgrade. | Yes |

`rehearse` reports `PASSED`, `BROKE` or `ERROR`. A call that fails the same way on both versions is
`SAME` unless you say what you expected, so give every scenario an `expected`.

## Results

Real runs, saved unedited with their provenance. The [full results](docs/RESULTS.md) have the
figures and what each one does not show.

| What was tested | Versions | Result |
| --- | --- | --- |
| [Parabola's indexer](examples/parabola-indexer/README.md), the version before its fix | 29 → 30 | `BROKE`: it could not read a ledger |
| The same indexer with a newer Stellar SDK, and its fixed version | 29 → 30 | `PASSED`, both |
| [A small Go app](https://github.com/stellarbrief/upgrade-preflight-example) using the Action from its own repository | 29 → 30 | `PASSED`, and `BROKE` with an older Go SDK |
| [A Python app](examples/rehearse-python/README.md), `stellar-sdk` 16.1.1 and 17.0.0 | 29 → 30 | `BROKE` with 16.1.1, `PASSED` with 17.0.0 |
| Rehearsal with our own app check using SDK 17.2.1 | 29 → 30 | `BROKE`: the check could not read a ledger |
| [OpenZeppelin's pausable token](examples/openzeppelin-token/README.md), 20 calls | 29 → 30 | `SAME` |
| Four bundled contracts, 5 calls | 29 → 30 | `SAME`, identical figures |
| Four bundled contracts, 5 calls | 28 → 29 | `SAME`, instructions down about 1.5% |
| Four bundled contracts, 5 calls | 27 → 28 | `COSTS_CHANGED`, instructions down 6% to 9% |

**[See it work in your browser](https://stellarbrief.github.io/playground/preflight/), without Docker.**
Pick a recorded rehearsal, such as Parabola's indexer, and read what it printed before and after the
upgrade. The same page re-classifies recorded comparisons at a cost threshold you choose.

## How we check the tool itself

- More than 150 unit tests cover the comparison rules, reports, config, argument encoding, the
  network driver (with Docker mocked) and the rehearsal (with a fake network).
- CI runs lint, type check, unit tests, build, and an integration test against one real network on
  every pull request.
- Five workflows, started by hand, run the real thing on GitHub's runners:
  [two-network comparison](.github/workflows/real-diff.yml),
  [third-party token](.github/workflows/real-contract.yml),
  [rehearsal](.github/workflows/rehearsal.yml),
  [third-party indexer](.github/workflows/real-app.yml) and
  [Python app](.github/workflows/python-app.yml). The last two fail unless the rehearsal catches a
  break that is known to be there.

Running it for real has found problems that unit tests did not: every scenario looked changed
because each network gives contracts different IDs; large integers crashed the comparison; and a
transaction the node asked to have resent was waited for instead, then reported as missing. Trying
it on a token we did not write showed that it could not deploy a contract with a constructor, and
did not notice a call that failed on both versions. Each is fixed.

What has **not** been checked: the two-network comparison is not part of automated CI
([#9](https://github.com/stellarbrief/upgrade-preflight/issues/9)), `rehearse` runs against a real
network only in those workflows and in the example repository. On Windows and macOS, CI runs lint,
type check, unit tests and build; `run` and `rehearse` themselves have only been run against Docker
on Linux.

## Limitations

What a result can tell you:

- **Only the calls or checks you write.** Anything you did not exercise is untested.
- **Costs are estimates.** Every resource and fee figure comes from `simulateTransaction`, also for
  calls that are then submitted. They are not metered on-ledger costs, and instruction counts
  include [a margin that makes changes in small calls look smaller](docs/WRITING_SCENARIOS.md#setting-a-cost-threshold).
- **Results that depend on time or randomness look like changes.** The two networks of `run` do not
  run at the same moment. [How to handle them](docs/WRITING_SCENARIOS.md#calls-whose-result-is-never-the-same-twice).
- **Local networks are not Testnet or Mainnet.** They start empty, with no existing state or
  traffic. Software versions and network settings are those inside the image you use.
- **`run` compares two fresh networks.** The older protocol is run by the newer node software, with
  the image's settings for that version.
- **`rehearse` changes the protocol, not the software.** The same Stellar RPC and Horizon run
  before and after. A break that a new server release causes on its own makes the check fail before
  the upgrade, and is reported as `ERROR`, not `BROKE`
  ([an example](examples/rehearse-python/README.md#what-it-showed)).
- **`rehearse` keeps the old settings.** Smart contract resource limits and fee settings are applied
  when the network starts, so new ones are not rehearsed.
- **Authorization is checked only where you ask.** Simulation approves every signature request
  unless a scenario says [who signs](docs/WRITING_SCENARIOS.md#checking-who-signs).

What it cannot do yet:

- Arguments that are 256-bit integers, timestamps or durations.
- Signing for a contract that checks its own signatures, such as a smart wallet.
- Testing a deployed contract with its saved data. Contracts are deployed empty from a `.wasm` file,
  though you can [download a deployed contract's code](docs/WRITING_SCENARIOS.md#testing-a-contract-that-is-already-deployed).
- Comparing a version with itself
  ([#20](https://github.com/stellarbrief/upgrade-preflight/issues/20)), choosing ports for `run`
  ([#36](https://github.com/stellarbrief/upgrade-preflight/issues/36)), or a timeout per scenario
  ([#10](https://github.com/stellarbrief/upgrade-preflight/issues/10)).

Rough edges to know about:

- Interrupting `run` can leave its containers running
  ([#14](https://github.com/stellarbrief/upgrade-preflight/issues/14)).
- `validate` checks the shape of a config, not that the `.wasm` files exist
  ([#22](https://github.com/stellarbrief/upgrade-preflight/issues/22)), and an invalid hex `bytes`
  value is changed silently ([#27](https://github.com/stellarbrief/upgrade-preflight/issues/27)).
- `stellar/quickstart:latest` changes over time. On 2026-10-06 it stopped running protocol 27.
  Pin a tag with `--image` when you need a result you can repeat.

## Status and what comes next

Early: before version 1.0, with one maintainer. Use `main`; the tagged `v0.1.0` is older and has
no `rehearse`, constructor arguments or `UNEXPECTED`. It is not published to npm.

The [roadmap](ROADMAP.md) has the order of work and what is not planned. In short:

- **Every upgrade:** test the new protocol, and publish the reports.
- **Now:** make every answer trustworthy, starting with the two-network comparison in CI
  ([#9](https://github.com/stellarbrief/upgrade-preflight/issues/9)).
- **Next:** make `rehearse` easy to use on a real project, with an example in Rust and
  more third-party contracts.
- **Later:** test closer to the real network, with new settings, signatures and deployed contracts.

## Documentation

| Read this | To |
| --- | --- |
| [Writing scenarios](docs/WRITING_SCENARIOS.md) | Describe your contract and calls. |
| [Rehearsing an upgrade](docs/REHEARSE.md) | Write setup and check commands. |
| [Using it in CI](docs/CI_USAGE.md) | Add the GitHub Action and read exit codes. |
| [Results](docs/RESULTS.md) | See what has been measured and how. |
| [Architecture](docs/ARCHITECTURE.md) | Understand how results are compared. |
| [Adding a network backend](docs/ADDING_A_NETWORK_BACKEND.md) | Run somewhere other than local Docker. |
| [Roadmap](ROADMAP.md) | See what comes next, and what is not planned. |
| [Changelog](CHANGELOG.md) | See what changed. |

## Contributing, security and license

See [CONTRIBUTING.md](CONTRIBUTING.md) to set up and pick an issue, and [SECURITY.md](SECURITY.md)
to report a vulnerability privately. This project is not affiliated with the Stellar Development
Foundation. MIT licensed; see [LICENSE](LICENSE).
