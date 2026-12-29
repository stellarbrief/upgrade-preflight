# Security Policy

## Reporting a vulnerability

Please do not open a public GitHub issue for a security vulnerability. Instead, use GitHub's
[private vulnerability reporting](https://github.com/stellarbrief/upgrade-preflight/security/advisories/new)
for this repository, or open a regular issue asking a maintainer to reach out privately if
that option isn't available to you.

## Scope

This project runs local, ephemeral Docker networks and generates throwaway test keypairs. The
tool itself does not connect to Testnet or Mainnet or use any real account.

`rehearse` runs the setup and check commands you give it, with your user's permissions, and copies
the last 30 lines each one printed into its report. Only give it commands you trust, and do not
print secrets in them: the report does not remove them.

Relevant concerns include (but aren't limited to):

- A generated test secret key leaking into logs, reports, or CI output. `src/sdk/accounts.ts`
  never persists secrets, and report renderers never receive a `Keypair`, only public
  addresses and results — but a new code path that threads a secret into a log line would be a
  real finding.
- A `preflight.config.yml` from an untrusted source causing unexpected `docker run` arguments —
  the config schema (`src/config/schema.ts`) only ever produces fixed, known flags; report if
  you find a way to inject arbitrary Docker arguments through a config value.
- The GitHub Action (`action/action.yml`) running with more permissions or network access than
  it needs.

## Supported versions

This project is pre-1.0; only the `main` branch receives fixes.
