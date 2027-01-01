# Example contracts

Four small, real Soroban contracts used as upgrade-preflight's own test fixtures and as the
demo case in the root [README](../README.md). Each targets a different kind of resource usage
so the diff engine has something distinct to report on:

| Contract | Exercises |
| --- | --- |
| `hello-world` | The default `stellar contract init` template — a pure, read-only call. |
| `counter` | Ledger read/write resource accounting (instance storage). |
| `heavy-loop` | CPU instruction cost, with no ledger I/O at all. |
| `auth` | `require_auth` / authorization resource cost. |

More examples:

- [`openzeppelin-token/`](openzeppelin-token/README.md): a token from OpenZeppelin's contracts,
  built from a pinned upstream commit rather than checked in.
- [`rehearse/`](rehearse/): the setup and check commands for
  [rehearsing an upgrade](../docs/REHEARSE.md).
- [`rehearse-python/`](rehearse-python/README.md): a Python check, run with releases of the Python
  SDK on both sides of protocol 30.

## Building

```bash
cd examples
stellar contract build
```

Compiled `.wasm` files land under `target/wasm32v1-none/release/` (gitignored — see the root
`.gitignore`). Committed, stable copies used by `../preflight.config.yml` and CI live in
[`wasm/`](wasm/), alongside a `CHECKSUMS.txt` — see [`wasm/README.md`](wasm/README.md) for how
to regenerate them after changing a contract.
