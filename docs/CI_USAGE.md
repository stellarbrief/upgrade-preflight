# Using upgrade-preflight in CI

## As a GitHub Action

```yaml
- uses: stellarbrief/upgrade-preflight/action@main
  with:
    config: preflight.config.yml
    from: '29'
    to: '30'
```

This requires a Linux runner with Docker available (GitHub-hosted `ubuntu-latest` runners have
it by default). See [`action/action.yml`](../action/action.yml) for all inputs — it's a thin
composite wrapper that installs Node, builds the CLI, and runs
`upgrade-preflight run --from <from> --to <to> --config <config>`, then writes the Markdown
report to the job summary. Its `markdown-report` and `json-report` outputs are the paths of the
two report files, for uploading as artifacts; `.github/workflows/real-contract.yml` does that.

## Exit codes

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
