# Upgrade rehearsal: protocol 29 → 30

**Verdict: ✅ PASSED**

The check passed on protocol 29 and again after upgrading to 30.

Quickstart image: `stellar/quickstart:latest`

Check command:

```
node examples/parabola-indexer/check.mjs
```

## Before the upgrade

Protocol 29, ledger 14: exit code 0, 0.8 s

```
Indexed ledgers 13 to 17 and saved the position.
```

## After the upgrade

Protocol 30, ledger 21: exit code 0, 0.8 s

```
Indexed ledgers 18 to 24 and saved the position.
```

## What this does not prove

This covers only what your check command does, on one local network, for one run. Smart contract resource settings stay at their protocol 29 values after the upgrade, so new limits or fee settings are not rehearsed. A check that fails now and then on its own can also show up here as `BROKE`: run it again before acting on it.
