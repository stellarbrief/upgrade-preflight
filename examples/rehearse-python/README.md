# A Python app across the upgrade, 29 → 30

[`check.py`](check.py) stands in for an app that follows the network, such as an indexer. It reads
events and decodes a ledger with [`stellar-sdk`](https://github.com/StellarCN/py-stellar-base), the
Python SDK. It needs no contract, so there is no setup command.

## Run it

Requires Docker, and Python with the SDK you want to test.

```bash
npm ci
npm run build
pip install "stellar-sdk==17.0.0"
node dist/cli/index.js rehearse --from 29 --to 30 \
  --check "python examples/rehearse-python/check.py"
```

## What it showed

The [workflow](../../.github/workflows/python-app.yml) runs three releases and fails unless each
gives this result
([run 53141108330](https://github.com/stellarbrief/upgrade-preflight/actions/runs/53141108330)).

| `stellar-sdk` | Protocol 29 | Protocol 30 | Verdict |
| --- | --- | --- | --- |
| 16.1.0 | could not read events | not reached | `ERROR` |
| 16.1.1 | read events and the ledger | `3 is not a valid StellarValueType` on the ledger | `BROKE` |
| 17.0.0 | read events and the ledger | read events and the ledger | `PASSED` |

- **16.1.1 is the case `rehearse` is for.** Everything works until the network upgrades, and then the
  app cannot decode a ledger. 17.0.0 is the release that
  [added protocol 30](https://github.com/StellarCN/py-stellar-base/releases/tag/17.0.0).
- **16.1.0 shows a limit of `rehearse`.** Its events call fails against the current Stellar RPC
  server, whatever the protocol (fixed in
  [16.1.1](https://github.com/StellarCN/py-stellar-base/releases/tag/16.1.1)). A rehearsal keeps
  the same server software before and after, so this shows as the check already failing, not as
  something the upgrade broke.

Only these three releases were run.
