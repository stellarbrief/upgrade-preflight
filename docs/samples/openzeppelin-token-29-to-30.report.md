# Upgrade Preflight: protocol 29 → 30

**Overall verdict: ✅ SAME**

Quickstart image: `stellar/quickstart:latest`

| Scenario | Verdict | Baseline | Target | Notes |
| --- | --- | --- | --- | --- |
| name | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| symbol | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| decimals | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| owner-transfers-to-alice | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| alice-balance | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| alice-approves-bob | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| allowance-after-approve | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| bob-spends-the-allowance | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| bob-overspends-the-allowance | ✅ SAME | failed | failed | Scenario failed identically on both protocol versions. |
| owner-mints-to-bob | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| bob-burns | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| alice-sends-more-than-she-has | ✅ SAME | failed | failed | Scenario failed identically on both protocol versions. |
| total-supply | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| bob-sends-a-mint-the-owner-signs | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| mint-without-the-owner-signature | ✅ SAME | failed | failed | Scenario failed identically on both protocol versions. |
| bob-cannot-pause | ✅ SAME | failed | failed | Scenario failed identically on both protocol versions. |
| owner-pauses | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| transfer-while-paused | ✅ SAME | failed | failed | Scenario failed identically on both protocol versions. |
| owner-unpauses | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |
| transfer-after-unpause | ✅ SAME | ok | ok | Same behavior and resource usage within threshold. |

### name — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 518226 | 518226 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 0 | 0 | +0.0% |
| readEntries | 2 | 2 | +0.0% |
| writeEntries | 0 | 0 | +0.0% |
| minResourceFee | 6364 | 6364 | +0.0% |

### symbol — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 518358 | 518358 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 0 | 0 | +0.0% |
| readEntries | 2 | 2 | +0.0% |
| writeEntries | 0 | 0 | +0.0% |
| minResourceFee | 6340 | 6340 | +0.0% |

### decimals — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 517351 | 517351 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 0 | 0 | +0.0% |
| readEntries | 2 | 2 | +0.0% |
| writeEntries | 0 | 0 | +0.0% |
| minResourceFee | 6329 | 6329 | +0.0% |

### owner-transfers-to-alice — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 701763 | 701763 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 296 | 296 | +0.0% |
| readEntries | 4 | 4 | +0.0% |
| writeEntries | 2 | 2 | +0.0% |
| minResourceFee | 84448 | 84448 | +0.0% |

### alice-balance — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 565685 | 565685 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 0 | 0 | +0.0% |
| readEntries | 3 | 3 | +0.0% |
| writeEntries | 0 | 0 | +0.0% |
| minResourceFee | 62555 | 62555 | +0.0% |

### alice-approves-bob — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 642405 | 642405 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 304 | 304 | +0.0% |
| readEntries | 3 | 3 | +0.0% |
| writeEntries | 1 | 1 | +0.0% |
| minResourceFee | 25015 | 25015 | +0.0% |

### allowance-after-approve — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 589737 | 589737 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 0 | 0 | +0.0% |
| readEntries | 3 | 3 | +0.0% |
| writeEntries | 0 | 0 | +0.0% |
| minResourceFee | 7036 | 7036 | +0.0% |

### bob-spends-the-allowance — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 864888 | 864888 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 600 | 600 | +0.0% |
| readEntries | 5 | 5 | +0.0% |
| writeEntries | 3 | 3 | +0.0% |
| minResourceFee | 86558 | 86558 | +0.0% |

### owner-mints-to-bob — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 719610 | 719610 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 256 | 256 | +0.0% |
| readEntries | 4 | 4 | +0.0% |
| writeEntries | 2 | 2 | +0.0% |
| minResourceFee | 107212 | 107212 | +0.0% |

### bob-burns — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 710544 | 710544 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 256 | 256 | +0.0% |
| readEntries | 4 | 4 | +0.0% |
| writeEntries | 2 | 2 | +0.0% |
| minResourceFee | 10242 | 10242 | +0.0% |

### total-supply — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 556147 | 556147 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 0 | 0 | +0.0% |
| readEntries | 3 | 3 | +0.0% |
| writeEntries | 0 | 0 | +0.0% |
| minResourceFee | 6546 | 6546 | +0.0% |

### bob-sends-a-mint-the-owner-signs — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 1563282 | 1563282 | +0.0% |
| diskReadBytes | 144 | 144 | +0.0% |
| writeBytes | 332 | 332 | +0.0% |
| readEntries | 6 | 6 | +0.0% |
| writeEntries | 3 | 3 | +0.0% |
| minResourceFee | 14794 | 14794 | +0.0% |

### owner-pauses — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 575805 | 575805 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 328 | 328 | +0.0% |
| readEntries | 2 | 2 | +0.0% |
| writeEntries | 1 | 1 | +0.0% |
| minResourceFee | 12305 | 12305 | +0.0% |

### owner-unpauses — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 582009 | 582009 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 328 | 328 | +0.0% |
| readEntries | 2 | 2 | +0.0% |
| writeEntries | 1 | 1 | +0.0% |
| minResourceFee | 8282 | 8282 | +0.0% |

### transfer-after-unpause — resource usage

| Metric | Baseline | Target | Δ |
| --- | --- | --- | --- |
| instructions | 737701 | 737701 | +0.0% |
| diskReadBytes | 0 | 0 | +0.0% |
| writeBytes | 296 | 296 | +0.0% |
| readEntries | 4 | 4 | +0.0% |
| writeEntries | 2 | 2 | +0.0% |
| minResourceFee | 10619 | 10619 | +0.0% |

## What to do next

No action needed for the scenarios tested. Consider adding more scenarios to widen coverage before the real upgrade vote.

## What this does not prove

This report covers only the 20 scenario(s) defined in the config. Any contract code path not exercised by a scenario is untested and not covered by this verdict.
