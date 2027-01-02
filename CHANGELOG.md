# Changelog

## Unreleased

- A `bytes` argument that is not valid hex is now refused when the config loads, with the value shown.
  Before, it was cut short or emptied without a word, so the contract was called with other data than
  the scenario said.
- CI now runs lint, type check, unit tests, build and `validate` on Windows and macOS too.
- `--help` describes the tool as testing your app as well as your contracts.
- Added a Python example for `rehearse` (`examples/rehearse-python`) and a workflow that runs it with
  `stellar-sdk` 16.1.0, 16.1.1 and 17.0.0. Documented that a rehearsal changes the protocol and not
  the server software.
- A scenario can list its `signers`. The network then checks the signatures, so a call that is
  missing one is reported as failing, and a call that needs a second account can be submitted.
- Arguments can be lists, maps, structs or an empty option (`vec`, `map`, `struct`, `void`), nested
  to any depth, so contracts that take them can be tested. Enum variants are written as a `vec`.
- `run` now uses the same accounts and contract addresses on both networks, so a value ordered by
  address is not reported as a change.
- A new argument type, `contract`, passes the address of a contract in the config to a constructor
  or a call, so contracts that work with other contracts can be tested.
- The Markdown report shows the old and new return value and the events that differ when a call's
  behavior changed. Both reports now also include that call's resource figures, which were dropped.
- The report no longer says "do not upgrade", which a contract developer does not decide, and it
  warns that results based on time or random numbers differ without a protocol change.
- Documented the margin Stellar RPC adds to instruction counts, and what it does to percentages.
- The Action can run `rehearse`: set `command: rehearse` with your own `check`, and optionally
  `setup` and `check-timeout`. Workflows that do not set `command` behave as before.
- The Action uses `actions/setup-node@v7`, which removes a deprecation warning from every run.
- Fixed `rehearse` reporting `PASSED` when the check command was blank, for example an unset
  variable. A blank `--check` or `--setup` is now refused.
- Added an example that rehearses a third-party indexer across the protocol 30 upgrade, at the
  version it broke and the version that fixed it (`examples/parabola-indexer`).
- A contract that no longer deploys on the target protocol, or a submitted transaction that fails
  only there, is now `BROKE` with a full report. Before, the first ended the run with no report
  and the second was blamed on the tool as `ERROR`. The JSON report marks such a result with
  `rejected`, and its `schemaVersion` is now `3`.
- A setting the config does not know is now an error that names it. Before, a misspelled one such as
  `expect` for `expected` was ignored, so the rule it described was never checked.
- A call that failed on the baseline and succeeds on the target was reported as "succeeded on
  both versions". It now says what happened.
- Rewrote the README around who the tool is for and its limits, moved the measured results to
  `docs/RESULTS.md`, and corrected statements in the other documents.
- Updated `@stellar/stellar-sdk` to 17.5.0, so the bundled rehearsal check can read protocol 30
  ledgers, and overrode the SDK's pinned `axios` 1.20.0 with 1.22.0 for its two security
  advisories.
- Contracts with a `__constructor` can be deployed (`contracts[].constructorArgs`), and an
  `account` argument type passes another funded account's address.
- `expected` is now enforced. A scenario both protocols agree on, but which did not do what was
  expected, gets the new `UNEXPECTED` verdict and exit code `1`. Before, a call that failed the
  same way on both was reported as `SAME`. The JSON report's `schemaVersion` is now `2`.
- The Action has `markdown-report` and `json-report` outputs and writes both files.
- Added `rehearse`: upgrades one running network and runs your own setup and check commands
  across the upgrade. See `docs/REHEARSE.md`.
- Fixed submitted transactions being waited for after the node answered `TRY_AGAIN_LATER`,
  which surfaced as `status=NOT_FOUND`. They are now sent again.
- Added `--image` (CLI), an `image` input (Action and the real-diff workflow), and an `image`
  field in the reports, because `stellar/quickstart:latest` moves and its core version decides
  which protocols can run. Found when `latest` was republished on 2026-10-06 and protocol 27
  stopped running on it.
- The CI integration test now pins a quickstart tag.
- Fixed the Action aborting before writing the report to the job summary on a non-zero verdict
  exit code.
- The Action has now been run end to end on GitHub's Linux runners.
- Added a real protocol 28 to 29 sample (`docs/samples/`).

### Known limitations

- Only the calls and checks you write are tested. Costs are RPC simulation estimates.
- The two-network comparison is not part of automated CI, and `rehearse` runs against a real
  network only in workflows started by hand.
- The GitHub Action has been used from one other repository, which belongs to this project.
- Authorization is checked only for scenarios with `signers`, and a contract that checks its own
  signatures, such as a smart wallet, cannot sign.
- Arguments that are 256-bit integers, timestamps or durations are not supported.
- A contract that is already deployed cannot be tested with its saved data.
- The drop in instruction counts from protocol 27 to 28 has not been traced to a cause.

The [README](README.md#limitations) has the full list.

## 0.1.0

First tagged version.

### What exists
- CLI: `run --from X --to Y`, `list-scenarios`, `validate`. Exit codes: `0` same or costs
  changed, `1` behavior changed or broke, `2` tool failure.
- Scenarios in `preflight.config.yml` (contract, function, typed arguments, optional submit,
  per-scenario cost threshold).
- Two real `stellar/quickstart` networks, one per protocol version, the same scenarios on both,
  and a diff with five verdicts: `SAME`, `COSTS_CHANGED`, `BEHAVIOR_CHANGED`, `BROKE`, `ERROR`.
- A check that each network's ledger reports the requested protocol before any scenario runs.
- Per-network contract and account identities normalized before diffing, so only real
  differences are reported.
- Markdown and JSON reports; a composite GitHub Action (`action/action.yml`).
- Four small example contracts with checked-in wasm and checksums.

### Verified
- Unit tests for the diff engine, normalization, config loading, argument encoding and reports.
- A real 27 to 28 run, reproduced twice with identical numbers (see the README).

### Known limitations
- The automated CI integration test boots one network. The two-network path runs only in the
  manual `Real cross-version diff` workflow.
- The example contracts are tiny; their cost figures are RPC simulation estimates and should not
  be extrapolated.
- The roughly 6% to 9% instruction drop from 27 to 28 has not been traced to a cause.
- The GitHub Action wrapper is not yet verified end to end.
- Requires Docker. Networks use `stellar/quickstart:latest` with `--protocol-version`.
