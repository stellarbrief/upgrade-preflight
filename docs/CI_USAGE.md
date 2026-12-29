# Using upgrade-preflight in CI

The GitHub Action needs a Linux runner with Docker; GitHub's `ubuntu-latest` has it. It installs
Node, builds the tool, runs it, and writes the report to the job summary. The `markdown-report` and
`json-report` outputs are the paths of the two report files, for uploading as artifacts.
[`action/action.yml`](../action/action.yml) lists every input.

For a complete repository to copy, see
[upgrade-preflight-example](https://github.com/stellarbrief/upgrade-preflight-example): a small Go app
that uses both commands.

## Rehearse an upgrade with your app

Build your app in earlier steps, then give the Action the command that checks it:

```yaml
- uses: actions/checkout@v7
- run: npm ci
- uses: stellarbrief/upgrade-preflight/action@main
  with:
    command: rehearse
    from: '29'
    to: '30'
    setup: npm run deploy:local   # optional, runs once
    check: npm test               # runs before and after the upgrade
```

Your commands start in the root of your repository, and get the network's address from
[these variables](REHEARSE.md#what-your-commands-receive). Each has 300 seconds, or
`check-timeout`.

The Action selects Node 22 for the rest of the job, including your commands. Set `node-version` to
use another version, 22.12 or newer.

## Compare contract calls

```yaml
- uses: stellarbrief/upgrade-preflight/action@main
  with:
    from: '29'
    to: '30'
    config: preflight.config.yml
```

This is `command: run`, the default.

## Exit codes

The step fails on any code except `0`. These are for `run`;
[`rehearse` has its own verdicts](REHEARSE.md#verdicts-and-exit-codes) with the same meaning for
each code.

- `0`: overall verdict `SAME` or `COSTS_CHANGED` — nothing broke.
- `1`: overall verdict `UNEXPECTED`, `BEHAVIOR_CHANGED` or `BROKE` — treat this as a CI failure.
  Also used, with no report, when the config is invalid or Docker is not available.
- `2`: there is no answer. Either a scenario has the verdict `ERROR`, or a network never started
  and there is no report. This is NOT a statement about what the upgrade does to your contract.

## Choosing the quickstart image

If every contract is refused on one protocol, suspect the image before your contracts.

The `image` input (CLI: `--image`) selects the `stellar/quickstart` image. It defaults to
`stellar/quickstart:latest`, which moves, and the core version inside an image decides which
protocols it can run: after `latest` was republished on 2026-10-06, protocol 27 no longer ran on
it. For reproducible CI, pin a tag from Docker Hub and bump it deliberately:

```yaml
- uses: stellarbrief/upgrade-preflight/action@main
  with:
    from: '27'
    to: '28'
    image: stellar/quickstart:v672-b1475.1-latest
```

The report records the image that was used.

## Running it locally first

```bash
npm ci
npm run build
node dist/cli/index.js run --from 29 --to 30 --config preflight.config.yml
```

Docker must be running locally for this — the CLI checks `docker info` up front and exits with
a clear message if it isn't available, rather than failing deep inside a network start.
