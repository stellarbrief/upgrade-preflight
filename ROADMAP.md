# Roadmap

Stellar changes its protocol several times a year, so this tool has recurring work. The goal:
**before each upgrade, anyone building on Stellar can find out on their own machine whether their
app and contracts will still work.**

This is an order of work, not a set of dates. Items come from limits that real runs showed. An item
without an issue number has no issue yet.

## Every protocol upgrade

This part repeats for as long as Stellar upgrades.

- Run the comparison and the rehearsal on the new protocol as soon as a
  [`stellar/quickstart`](https://github.com/stellar/quickstart) image supports it.
- Save the unedited reports in [`docs/samples/`](docs/samples/) and explain them in
  [Results](docs/RESULTS.md).
- Update the Stellar SDK, and say which versions could and could not read the new ledgers.

Done so far: 27 → 28, 28 → 29 and 29 → 30 comparisons, and 29 → 30
rehearsals.

## Done

- Compare contract calls on two real local networks (`run`).
- Upgrade one running network under your own check (`rehearse`).
- Expected results that are enforced, so a call that fails on both versions is noticed.
- Contracts with constructors, tested on a token this project did not write.
- A rehearsal of an open-source indexer this project did not write, at the version protocol 30 broke
  and the version that fixed it.
- A GitHub Action for `run`, with report files as outputs.

## Now: make every answer trustworthy

| Work | Done when |
| --- | --- |
| Run the two-network comparison in CI ([#9](https://github.com/stellarbrief/upgrade-preflight/issues/9)) | A change that breaks the comparison fails the pull request. |
| Clean up when a run is interrupted ([#14](https://github.com/stellarbrief/upgrade-preflight/issues/14)) | Ctrl-C or a cancelled job leaves no containers behind. |
| Record exactly which image ran ([#15](https://github.com/stellarbrief/upgrade-preflight/issues/15)) | A report names the image by digest, so a result can be repeated. |
| Stop runs from hanging ([#10](https://github.com/stellarbrief/upgrade-preflight/issues/10), [#29](https://github.com/stellarbrief/upgrade-preflight/issues/29)) | A stuck call or network ends with a clear message. |
| Catch mistakes before Docker starts ([#19](https://github.com/stellarbrief/upgrade-preflight/issues/19), [#20](https://github.com/stellarbrief/upgrade-preflight/issues/20), [#22](https://github.com/stellarbrief/upgrade-preflight/issues/22), [#25](https://github.com/stellarbrief/upgrade-preflight/issues/25) to [#28](https://github.com/stellarbrief/upgrade-preflight/issues/28)) | A wrong version, missing file or bad argument is refused at once, with the reason. |

## Next: make the rehearsal easy to use on a real project

| Work | Done when |
| --- | --- |
| `rehearse` in the GitHub Action | A repository can rehearse an upgrade by adding one step with its own setup and check commands. |
| Use the Action from a different repository | A public run in another repository is linked from [Results](docs/RESULTS.md). |
| Examples in more languages | A check written with the Rust, Go or Python SDK runs in the rehearsal workflow. |
| More third-party contracts ([#16](https://github.com/stellarbrief/upgrade-preflight/issues/16)) | At least one tested contract calls another contract. |

## Later: test closer to the real network

These need investigation first, and some may turn out not to be practical.

| Work | Done when |
| --- | --- |
| New network settings during a rehearsal | The upgraded network also gets the new version's resource limits and fees, not only its rules. |
| Struct, vector, map and enum arguments | A contract that takes them can be tested with `run`. |
| Calls that need another account's signature | A scenario can say who signs, and a missing signature is a failure. |
| Contracts that are already deployed | The code of a deployed contract can be fetched and tested. Copying its data is a separate question. |
| Explain the cost drop from protocol 27 to 28 ([#17](https://github.com/stellarbrief/upgrade-preflight/issues/17)) | The cause is known, or what was ruled out is written down. |

## Not planned

- **A hosted service or dashboard.** The tool runs on your machine or CI, and the report is a file.
- **Anything that uses real funds or signs on Mainnet.**
- **AI-written verdicts.** Every verdict comes from a rule you can read in the code.
- **Rehearsing the validator vote.** [upgrade-drill](https://github.com/stellarbrief/upgrade-drill)
  does that.
- **A security audit.** Passing here says nothing about whether a contract is safe.

## Helping

Pick any [open issue](https://github.com/stellarbrief/upgrade-preflight/issues), and read
[CONTRIBUTING.md](CONTRIBUTING.md) first. For an item here with no issue, open one to agree on the
approach before writing code. If an upgrade broke something this tool would have missed, please
report it: that is the best way to change this list.
