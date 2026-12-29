# A token from someone else's code, on protocol 29 and 30

The other examples are small contracts written for this repository. This one is not ours: it is
[OpenZeppelin's pausable fungible token](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/examples/fungible-pausable)
(stellar-contracts v0.8.0, commit `ddc327eb92d63709436da3a8455f641c2d5476c5`, MIT). It is an
example built on a library, not a token someone has deployed on mainnet.

## Result

[Run 52589396290](https://github.com/stellarbrief/upgrade-preflight/actions/runs/52589396290),
29 December 2026, overall verdict `SAME`: 20 of 20 scenarios. The full
[report](../../docs/samples/openzeppelin-token-29-to-30.report.md) and its
[provenance](../../docs/samples/openzeppelin-token-29-to-30.provenance.json) are saved.

| What was called | On both protocols |
| --- | --- |
| `name`, `symbol`, `decimals`, `total_supply`, `balance`, `allowance` | succeeded, same values |
| `transfer`, `approve`, `transfer_from`, `mint`, `burn` | succeeded, same events |
| `pause`, `unpause`, a transfer after unpausing | succeeded |
| A `mint` sent by someone else, [signed by the owner](../../docs/WRITING_SCENARIOS.md#checking-who-signs) | succeeded |
| A `mint` without the owner's signature | refused, `Error(Auth, InvalidAction)` |
| Spending more than the allowance | refused, `#101` |
| Sending more than the balance | refused, `#100` |
| `pause` by someone who is not the owner | refused, `#1` |
| A transfer while paused | refused, `#1000` |

For someone who maintains a token like this, it means these calls behave the same after the
upgrade and need no contract change. It says nothing about the code around the contract: a client
library that cannot read the newer ledgers does not show up here. That is what
[`rehearse`](../../docs/REHEARSE.md) is for.

## How much the numbers move by themselves

In the run above every resource figure is the same on 29 and 30. Earlier runs, when each network
used its own random accounts, showed differences of less than 1% in the instruction counts of a few
transfer calls, both between 29 and 30 and between two runs of the same setup (52541853043 and
52543079338). `run` now gives both networks the same accounts, which is the likely reason they are
gone; that was not tested separately. Either way they were well inside the 5% threshold.

## Run it

The **Real contract check** workflow does all of this. By hand, with Docker, Node 22 and the
Stellar CLI, from the repository root:

```bash
git clone https://github.com/OpenZeppelin/stellar-contracts ../stellar-contracts
git -C ../stellar-contracts checkout ddc327eb92d63709436da3a8455f641c2d5476c5
(cd ../stellar-contracts && stellar contract build --locked --package fungible-pausable-example)
cp ../stellar-contracts/target/wasm32v1-none/release/fungible_pausable_example.wasm \
  examples/openzeppelin-token/token.wasm

npm ci && npm run build
node dist/cli/index.js run --from 29 --to 30 \
  --config examples/openzeppelin-token/preflight.config.yml
```

The workflow is the tested path; the commands above are its steps and have not been run on a
second machine.

## What got in the way

Recorded because the next person will meet them too.

- The tool could not deploy a contract with a constructor, pass another account as an argument,
  or check an expected result. All three were added to run this.
- Checking that only the owner can `mint` needed `signers`, added later.
- A plain `cargo build` fails on `soroban-sdk` 28: the Stellar CLI has to build it.
- Passing the same protocol to `--from` and `--to`, for a control run, fails because both
  containers get the same name
  ([#20](https://github.com/stellarbrief/upgrade-preflight/issues/20)).

## What this does not cover

- Both networks came from one image, so protocol 29 here is the newer node software speaking
  protocol 29. Each network used the image's copy of the Testnet settings for its version, not the
  settings read from Testnet itself.
- Authorization is checked only for the two `mint` calls with `signers`. The other calls are
  simulated in recording mode, which approves every signature they ask for.
- `burn_from`, storage expiry and anything else not in the table.
