# Upgrade rehearsal: protocol 29 → 30

**Verdict: ✅ PASSED**

The check passed on protocol 29 and again after upgrading to 30.

Quickstart image: `stellar/quickstart:latest`

Check command:

```
node examples/parabola-indexer/check.mjs
```

## Before the upgrade

Protocol 29, ledger 13: exit code 0, 0.5 s

```
Indexed ledgers 12 to 16 and saved the position.
```

## After the upgrade

Protocol 30, ledger 20: exit code 0, 0.5 s

```
Indexed ledgers 17 to 22 and saved the position.
```

## What this does not prove

This covers only what your check command does, on one local network, for one run. Smart contract resource settings stay at their protocol 29 values after the upgrade, so new limits or fee settings are not rehearsed. A check that fails now and then on its own can also show up here as `BROKE`: run it again before acting on it.
