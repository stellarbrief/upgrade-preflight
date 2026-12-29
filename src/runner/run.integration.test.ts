import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadConfig, parseConfig } from '../config/loader.js';
import type { PreflightConfig } from '../config/schema.js';
import { diffRun } from '../diff/engine.js';
import { isDockerAvailable } from '../network/docker-available.js';
import { createIdentities } from '../sdk/accounts.js';
import { runAgainstProtocol } from './run.js';

// Pinned on purpose. `stellar/quickstart:latest` moves, and the image's core version decides
// which protocols it can run: this test passed on v672 and began failing at protocol 27 after
// `latest` was republished on 2026-10-06 (HostError during the first prepareTransaction). Bump
// this deliberately, together with the protocol under test, not by following `latest`.
const QUICKSTART_IMAGE = 'stellar/quickstart:v672-b1475.1-latest';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = resolve(HERE, '../../preflight.config.yml');
const WASM_DIR = resolve(HERE, '../../examples/wasm');

// Computed once at collection time, per vitest's documented top-level-await support, so
// `it.skipIf` sees a real boolean rather than a pending promise.
const dockerAvailable = await isDockerAvailable();
const wasmFilesPresent = existsSync(WASM_DIR) && existsSync(resolve(WASM_DIR, 'hello-world.wasm'));

/** Adds two things a real network refuses: a file that is not wasm, and a call that simulates fine
 * but fails on the ledger because it needs the signature of an account that did not sign. Also a
 * call that is given another contract's address, one that needs the refused contract's, and the
 * unsigned call again, checked with and without the signature it needs. */
function withRefusals(config: PreflightConfig): PreflightConfig {
  return parseConfig({
    ...config,
    accounts: [...config.accounts, 'absent'],
    contracts: [...config.contracts, { name: 'not-a-contract', wasm: './package.json' }],
    scenarios: [
      ...config.scenarios,
      { name: 'not-a-contract', contract: 'not-a-contract', function: 'get' },
      {
        name: 'unsigned',
        contract: 'auth',
        function: 'restricted',
        args: [{ type: 'account', value: 'absent' }],
        submit: true,
      },
      {
        name: 'takes-a-contract',
        contract: 'auth',
        function: 'restricted',
        args: [{ type: 'contract', value: 'counter' }],
      },
      {
        name: 'needs-not-a-contract',
        contract: 'auth',
        function: 'restricted',
        args: [{ type: 'contract', value: 'not-a-contract' }],
      },
      {
        name: 'no-signature',
        contract: 'auth',
        function: 'restricted',
        args: [{ type: 'account', value: 'absent' }],
        signers: [],
      },
      {
        name: 'signed-by-the-other-account',
        contract: 'auth',
        function: 'restricted',
        args: [{ type: 'account', value: 'absent' }],
        signers: ['absent'],
        submit: true,
      },
    ],
  });
}

describe('runAgainstProtocol (integration)', () => {
  it.skipIf(!dockerAvailable || !wasmFilesPresent)(
    'runs every example scenario against a real local network and produces resource data',
    async () => {
      const config = await loadConfig(CONFIG_PATH);
      const configDir = resolve(HERE, '../..');

      const withExtras = withRefusals(config);
      const allResults = await runAgainstProtocol(withExtras, {
        identities: createIdentities(withExtras.accounts),
        hostPort: 8100,
        containerName: 'upgrade-preflight-it',
        protocolVersion: 27,
        configDir,
        image: QUICKSTART_IMAGE,
      });

      const results = allResults.slice(0, config.scenarios.length);
      const [notAContract, unsigned, takesContract, needsRefused, noSignature, signed] =
        allResults.slice(config.scenarios.length);
      expect(noSignature).toMatchObject({ status: 'ok', success: false });
      expect(noSignature?.contractError).toContain('Error(Auth, InvalidAction)');
      expect(signed).toMatchObject({ status: 'ok', success: true });
      expect(takesContract).toMatchObject({ status: 'ok', success: true });
      expect(needsRefused).toMatchObject({ status: 'error', rejected: 'deployment' });
      expect(notAContract).toMatchObject({ status: 'error', rejected: 'deployment' });
      expect(unsigned).toMatchObject({ status: 'error', rejected: 'transaction' });
      expect(unsigned?.toolError).toContain('failed on the ledger');

      expect(results).toHaveLength(config.scenarios.length);
      for (const result of results) {
        expect(result.status).toBe('ok');
      }

      const helloResult = results.find((r) => r.scenario === 'say-hello');
      expect(helloResult?.success).toBe(true);
      expect(helloResult?.resources).not.toBeNull();

      // Diffing a run against itself must always report SAME.
      const selfDiff = diffRun(27, 27, results, results, () => 5);
      expect(selfDiff.overallVerdict).toBe('SAME');
    },
    180_000
  );

  it('logs why it skipped, when it skips', () => {
    if (!dockerAvailable) {
      console.log('upgrade-preflight integration test skipped: Docker is not available.');
    } else if (!wasmFilesPresent) {
      console.log(
        'upgrade-preflight integration test skipped: examples/wasm/*.wasm not built — run `cd examples && stellar contract build` and copy the outputs, see examples/wasm/README.md.'
      );
    }
    expect(true).toBe(true);
  });
});
