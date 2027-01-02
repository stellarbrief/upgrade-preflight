# Writing scenarios

A `preflight.config.yml` declares which contracts to deploy and which function calls
("scenarios") to run against them on both protocol versions.

## Minimal example

```yaml
contracts:
  - name: hello-world
    wasm: ./examples/wasm/hello-world.wasm

accounts:
  - default

scenarios:
  - name: say-hello
    contract: hello-world
    function: hello
    args:
      - type: symbol
        value: world
```

## Top-level fields

A field that is not listed on this page is an error, so a misspelled one is not silently ignored.

- `contracts` (required, at least one): `{ name, wasm, constructorArgs? }`. `wasm` is a path
  to a compiled contract, resolved relative to the config file's own directory.
  `constructorArgs` (default `[]`) is passed to the contract's `__constructor` at deploy time,
  written the same way as scenario `args`.
- `accounts` (optional, default `["default"]`): names for the funded accounts scenarios can use
  as their source account or pass as arguments. The first one also deploys the contracts. A new
  keypair is generated for each name on every run, and funded by friendbot on both networks —
  configs never contain secret keys.
- `thresholds.costPercent` (optional, default `5`): the global resource-change threshold. A
  scenario's own `thresholds.costPercent` overrides this.
- `scenarios` (required, at least one): see below.

## Scenario fields

- `name` (required): must be unique; used to match a baseline result to its target result.
- `contract` (required): must match a `contracts[].name`.
- `function` (required): the contract function to call.
- `args` (optional, default `[]`): an ordered list of typed arguments. Each entry is
  `{ type, value }` (or just `{ type: source-account }`, see below). Supported types:
  `u32`, `i32`, `u64`, `i64`, `u128`, `i128` (the 64/128-bit integer types take `value` as a
  *string*, to avoid JS number precision loss), `bool`, `string`, `symbol`, `address` (a `G...`
  or `C...` strkey), `bytes` (hex: pairs of `0`-`9` and `a`-`f`, without `0x`; `''` is no bytes), `account` (`value` is a name from `accounts[]`,
  passed as that account's address), `contract` (`value` is a name from `contracts[]`, passed as
  that contract's address), `vec`, `map`, `struct` and `void` (see
  [Lists, maps, structs and enums](#lists-maps-structs-and-enums)), and the special
  `source-account` type described below.
- `sourceAccount` (optional, default `"default"`): which named account signs/submits this call.
- `submit` (optional, default `false`): when `false`, the scenario only *simulates* the call
  (no state change, no fee spent) — this is enough to compare behavior and cost. Set `true` for
  scenarios whose state-changing effect you specifically want to exercise (e.g. the `counter`
  example's `increment`).
- `signers` (optional): names from `accounts[]` that sign the call. See
  [Checking who signs](#checking-who-signs). Left out, authorization is not checked.
- `expected` (optional): `{ success?, errorContains? }`, what should happen on both protocols.
  `success: true` means the call succeeds, `success: false` that it fails, and `errorContains`
  that it fails with an error containing that text (for example `"Error(Contract, #101)"`). When
  the two protocols agree but this is not met, the verdict is `UNEXPECTED`. Without it, a call
  that fails the same way on both is `SAME`.
- `thresholds.costPercent` (optional): overrides the global threshold for this scenario only.

### Giving a contract another contract's address

A vault or a pool is usually told which token to use when it is deployed. Name that contract with
the `contract` type:

```yaml
contracts:
  - name: token
    wasm: ./token.wasm
  - name: vault
    wasm: ./vault.wasm
    constructorArgs:
      - { type: contract, value: token }
```

Contracts are deployed in the order listed, so a constructor can only name a contract listed before
its own. A scenario argument can name any of them. If the newer protocol refuses to deploy a
contract, every call that needs it, directly or through another contract, is reported as `BROKE`.

### Lists, maps, structs and enums

These hold other arguments, to any depth, so `account` and `contract` work inside them.

```yaml
args:
  # Vec<u32>
  - type: vec
    value:
      - { type: u32, value: 1 }
      - { type: u32, value: 2 }
  # Map<Address, i128>
  - type: map
    value:
      - key: { type: account, value: alice }
        value: { type: i128, value: "100" }
  # a struct with named fields
  - type: struct
    value:
      threshold: { type: u32, value: 2 }
```

Map entries and struct fields can be written in any order; they are sorted as the network requires.

The other Rust types are written with these:

| Rust | Write it as |
| --- | --- |
| Tuple, or a struct without field names | `vec` |
| Enum variant, such as `Signer::Delegated(address)` | `vec` whose first item is the variant's name as a `symbol`, followed by its values |
| Enum variant without values, such as `Kind::Default` | `vec` holding only the name |
| Enum with number values (`#[repr(u32)]`) | `u32` |
| `Option<T>` | the value itself, or `{ type: void }` for none |

A call that does not match the contract's types fails the same way on both protocols. Set
`expected: { success: true }` so that is reported as `UNEXPECTED`, not `SAME`.

### The `source-account` arg type

Some contracts (like the bundled `auth` example) need the transaction's own source account
passed in as a contract argument — for example to call `.require_auth()` on it. Since a fresh
keypair is generated per run, the config can't hardcode that address. Use:

```yaml
args:
  - type: source-account
```

and the runner substitutes the actual funded account's public key at execution time.

## Checking who signs

A contract calls `require_auth` to insist that an account agreed to a call. By default the tool only
simulates, and simulation approves every such request: a call that nobody signed still succeeds.

Give a scenario `signers` and only those accounts sign. The network then checks the signatures, and
a call that is missing one fails with `Error(Auth, InvalidAction)`:

```yaml
scenarios:
  # bob sends the transaction, the owner agrees to the mint
  - name: owner-signs
    contract: token
    function: mint
    sourceAccount: bob
    args:
      - { type: account, value: bob }
      - { type: i128, value: "50" }
    signers: [owner]
    expected: { success: true }
  # the same call without the owner
  - name: owner-does-not-sign
    contract: token
    function: mint
    sourceAccount: bob
    args:
      - { type: account, value: bob }
      - { type: i128, value: "50" }
    signers: []
    expected: { errorContains: "Error(Auth, InvalidAction)" }
```

- **The sender always signs.** The account in `sourceAccount` signs the transaction itself, and that
  counts for `require_auth`. To check that a call is refused without someone's signature, send it
  from a different account.
- **With `submit: true`**, the signatures go with the transaction, so a call that needs a second
  account can be sent.
- **Cost figures** then include checking the signatures.
- **Ordinary accounts only.** A contract that checks its own signatures, such as a smart wallet,
  cannot sign here, so a call that needs it to is refused.

## Testing a contract that is already deployed

`run` needs a `.wasm` file. If all you have is the contract's ID, the Stellar CLI downloads the code
that is running:

```bash
stellar contract fetch --contract-id C... --network testnet --out-file contract.wasm
```

Then point `wasm` at that file. For mainnet, give your
[RPC provider](https://developers.stellar.org/docs/data/apis/rpc/providers) with `--rpc-url`, and
`--network-passphrase "Public Global Stellar Network ; September 2015"`.

Only the code comes with it:

- **Saved data does not.** The contract is deployed empty on both test networks.
- **Constructor arguments do not.** If the contract has a `__constructor`, write its arguments in
  `constructorArgs`. `stellar contract info interface --wasm contract.wasm` shows what it takes.
- **Setup done after deployment does not.** Repeat calls such as `initialize` as scenarios with
  `submit: true`, before the calls that need them.
- A Stellar Asset Contract has no code to download.

To test against a contract's real saved data, see Stellar's
[fork testing guide](https://developers.stellar.org/docs/build/guides/testing/fork-testing). It runs
your Rust tests against a copy of the data; it does not put that data on a network being upgraded.

## Choosing `submit: true` vs. simulation-only

Simulation (`submit: false`) is cheaper and sufficient for comparing return values, events, and
resource costs — this covers most scenarios. Use `submit: true` only when you need to observe
an actual, finalized state change (for example, to then run a second scenario that reads back
the updated state) — see the `counter` scenarios in
[`preflight.config.yml`](../preflight.config.yml) for that pattern. Return values, events and
resource figures come from the simulation in both cases.

## Calls whose result is never the same twice

The two networks start separately and run at different times. A call that returns or emits the time,
the ledger number or a random number gives a different answer on each, and is reported as
`BEHAVIOR_CHANGED` with no protocol change. The report shows both values, so this is usually easy to
see. Leave such calls out, or test one that uses the value without returning it.

Addresses are not a problem: the accounts and contracts a run creates are replaced with fixed
stand-ins before comparing. Return values show them by name, such as `<account:alice>`; in events
they appear as made-up addresses.

## Setting a cost threshold

Instruction counts include a margin added by Stellar RPC, the larger of 4% or 50,000
([source](https://github.com/stellar/rs-soroban-env/blob/main/soroban-simulation/src/simulation.rs)).
For a call that uses few instructions the margin hides part of the change, so a real change can stay
under the default 5%. Use a lower `costPercent` for small calls if that matters to you.

## Limits

- Authorization is checked only for scenarios with `signers`, and only ordinary accounts can sign.
  See [Checking who signs](#checking-who-signs).
