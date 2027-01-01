# Rehearsing an upgrade

`run` compares two separate, fresh networks. A real upgrade is different: it happens to one
network that already holds your accounts, contracts and data, while your app is using it.
`rehearse` does that on your machine.

1. Starts a local network on the current protocol.
2. Runs your setup command, once.
3. Runs your check command.
4. Upgrades that same network, while it is running.
5. Runs the same check again.

The check is any command that exits `0` when your app works. It can be written in any language:
a test suite, a script that reads your contract, your indexer processing one ledger.

## Try the bundled example

Requires Docker.

```bash
npm ci
npm run build
node dist/cli/index.js rehearse --from 29 --to 30 \
  --setup "node examples/rehearse/setup.mjs" \
  --check "node examples/rehearse/check.mjs"
```

[`setup.mjs`](../examples/rehearse/setup.mjs) deploys a counter contract and increments it
twice. [`check.mjs`](../examples/rehearse/check.mjs) stands in for an app: it confirms the
counter still holds 2, then reads and decodes a ledger.

## See it catch a real break

[`examples/parabola-indexer`](../examples/parabola-indexer/README.md) rehearses an indexer from
another project, at the version that stopped working on protocol 30 and at the version that fixed it.
[`examples/rehearse-python`](../examples/rehearse-python/README.md) does the same with releases of
the Python SDK.

## What your commands receive

Both commands run in the directory you started the tool from, with these variables set.

| Variable | Value |
| --- | --- |
| `STELLAR_RPC_URL` | The network's RPC endpoint |
| `STELLAR_HORIZON_URL` | The network's Horizon endpoint |
| `STELLAR_FRIENDBOT_URL` | Funds a new account: `?addr=G...` |
| `STELLAR_NETWORK_PASSPHRASE` | The local network's passphrase |
| `PREFLIGHT_PHASE` | `setup`, `before` or `after` |
| `PREFLIGHT_PROTOCOL` | The protocol the network is on now |
| `PREFLIGHT_LEDGER` | A ledger closed on that protocol, already visible to RPC and Horizon |
| `PREFLIGHT_STATE_DIR` | A temporary directory for passing things from setup to the check |

To test decoding across the upgrade, read ledger `PREFLIGHT_LEDGER`. In the `after` run it was
produced by the new protocol.

Point your app at the network through these variables. A check that talks to a public network,
or to addresses written into its own config, rehearses nothing.

The local network speaks plain `http`. Some apps, and the Stellar SDK unless told `allowHttp`, only
accept `https`. If yours has no option for it, a small relay in front of the network works; the
Parabola example has one.

## In CI

The GitHub Action runs this with `command: rehearse`. See
[Using it in CI](CI_USAGE.md#rehearse-an-upgrade-with-your-app).

## Verdicts and exit codes

| Verdict | Exit | Meaning |
| --- | --- | --- |
| `PASSED` | `0` | The check passed before and after. |
| `BROKE` | `1` | The check passed before the upgrade and failed or timed out after it. |
| `ERROR` | `2` | No answer: the network did not start or upgrade, setup failed, or the check already failed before the upgrade. |

An invalid command line, a blank command or a missing Docker exits `1` before anything is started.

## Options

| Option | Default | |
| --- | --- | --- |
| `--image <ref>` | `stellar/quickstart:latest` | The image's `stellar-core` version decides which protocols it can run. |
| `--port <port>` | `8000` | Local port for the network. |
| `--start-timeout <seconds>` | `600` | Raise it on a slow machine. |
| `--check-timeout <seconds>` | `300` | Applies to each command. Everything the command started is killed. |
| `--markdown-out <path>`, `--json-out <path>` | | Write the report to a file. |

The report includes the last 30 lines each command printed. Do not print secrets in them.

On Windows the commands run in `cmd.exe`; elsewhere in `/bin/sh`.

## What it does not prove

- It covers only what your check does.
- One local network, one upgrade, one run. A check that fails now and then on its own can show
  up as `BROKE`, so run it again before acting on it.
- Only the protocol changes. The same server software runs before and after, so a break that a new
  Stellar RPC or Horizon release causes on its own makes the check fail before the upgrade, and the
  verdict is `ERROR`.
- Smart contract resource settings are applied when the network starts, so after the upgrade
  they are still the old protocol's. New limits and fee settings are not rehearsed.
- It is not a Testnet run. Traffic, existing state and other services are not there.
