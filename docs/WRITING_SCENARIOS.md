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
  as their source account or pass as arguments. The first one also deploys the contracts. A fresh keypair is generated and funded via friendbot for each name,
  fresh on every run — configs never contain secret keys.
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
  or `C...` strkey), `bytes` (a hex string), `account` (`value` is a name from `accounts[]`,
  passed as that account's address), and the special `source-account` type described below.
  Struct, vector, map and enum arguments are not supported.
- `sourceAccount` (optional, default `"default"`): which named account signs/submits this call.
- `submit` (optional, default `false`): when `false`, the scenario only *simulates* the call
  (no state change, no fee spent) — this is enough to compare behavior and cost. Set `true` for
  scenarios whose state-changing effect you specifically want to exercise (e.g. the `counter`
  example's `increment`).
- `expected` (optional): `{ success?, errorContains? }`, what should happen on both protocols.
  `success: true` means the call succeeds, `success: false` that it fails, and `errorContains`
  that it fails with an error containing that text (for example `"Error(Contract, #101)"`). When
  the two protocols agree but this is not met, the verdict is `UNEXPECTED`. Without it, a call
  that fails the same way on both is `SAME`.
- `thresholds.costPercent` (optional): overrides the global threshold for this scenario only.

### The `source-account` arg type

Some contracts (like the bundled `auth` example) need the transaction's own source account
passed in as a contract argument — for example to call `.require_auth()` on it. Since a fresh
keypair is generated per run, the config can't hardcode that address. Use:

```yaml
args:
  - type: source-account
```

and the runner substitutes the actual funded account's public key at execution time.

## Choosing `submit: true` vs. simulation-only

Simulation (`submit: false`) is cheaper and sufficient for comparing return values, events, and
resource costs — this covers most scenarios. Use `submit: true` only when you need to observe
an actual, finalized state change (for example, to then run a second scenario that reads back
the updated state) — see the `counter` scenarios in
[`preflight.config.yml`](../preflight.config.yml) for that pattern. Return values, events and
resource figures come from the simulation in both cases.

## Limits

- Only the source account signs. A `submit: true` call that needs another account's signature
  cannot be sent.
- Authorization is not checked: simulation records the signatures a call would need instead of
  requiring them.
