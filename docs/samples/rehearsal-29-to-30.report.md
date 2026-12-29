# Upgrade rehearsal: protocol 29 → 30

**Verdict: ❌ BROKE**

The check passed on protocol 29 and failed (exit code 1) after upgrading to 30.

Quickstart image: `stellar/quickstart:latest`

Setup command:

```
node examples/rehearse/setup.mjs
```

Check command:

```
node examples/rehearse/check.mjs
```

## Before the upgrade

Protocol 29, ledger 24: exit code 0, 1.6 s

```
Contract data is intact: the counter holds 2.
Read and decoded ledger 24.
```

## After the upgrade

Protocol 30, ledger 31: exit code 1, 1.8 s

```
Contract data is intact: the counter holds 2.
file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:485
      throw new XdrError(`${path}: unknown enum value ${value}`);
            ^

XdrError: LedgerCloseMeta.v2.v2.ledgerHeader.header.scpValue.ext.v: unknown enum value 3
    at EnumType._read (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:485:13)
    at UnionType._read (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:861:42)
    at StructType._read (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:748:29)
    at StructType._read (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:748:29)
    at StructType._read (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:748:29)
    at StructType._read (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:748:29)
    at readUnionArm (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:932:35)
    at UnionType._read (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:872:14)
    at UnionType.decode (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/js-xdr/dist/js-xdr.mjs:306:24)
    at LedgerCloseMetaBase.fromXdr (file:///home/runner/work/upgrade-preflight/upgrade-preflight/node_modules/@stellar/stellar-sdk/lib/esm/xdr/values/xdr-value.js:50:43)

Node.js v22.24.0
```

## What this does not prove

This covers only what your check command does, on one local network, for one run. Smart contract resource settings stay at their protocol 29 values after the upgrade, so new limits or fee settings are not rehearsed. A check that fails now and then on its own can also show up here as `BROKE`: run it again before acting on it.
