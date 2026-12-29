import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { QuickstartNetwork } from '../network/quickstart.js';
import type { CommandOptions, CommandResult } from './command.js';
import { rehearse, type RehearsalDeps, type RehearsalOptions } from './run.js';

const ok: CommandResult = { exitCode: 0, timedOut: false, durationMs: 10, outputTail: 'fine' };
const failed: CommandResult = { ...ok, exitCode: 1, outputTail: 'boom' };

const OPTS: RehearsalOptions = {
  from: 29,
  to: 30,
  image: 'img',
  hostPort: 8000,
  containerName: 'net',
  check: 'my-check',
  cwd: '.',
  startTimeoutMs: 1_000,
  checkTimeoutMs: 1_000,
};

/** A fake network whose commands return `results` in order. */
function fakes(...results: CommandResult[]) {
  const events: string[] = [];
  const envs: NodeJS.ProcessEnv[] = [];
  const stop = vi.fn(async () => {});
  const network: QuickstartNetwork = {
    containerName: 'net',
    rpcUrl: 'http://rpc',
    friendbotUrl: 'http://friendbot',
    horizonUrl: 'http://horizon',
    networkPassphrase: 'pass',
    stop,
  };
  let sequence = 100;
  const deps: RehearsalDeps = {
    start: vi.fn(async () => network),
    readyLedger: vi.fn(async (_network, protocol: number) => {
      events.push(`ready ${protocol}`);
      return (sequence += 1);
    }),
    requestUpgrade: vi.fn(async (_name: string, protocol: number) => {
      events.push(`upgrade ${protocol}`);
      return '';
    }),
    run: vi.fn(async (command: string, options: CommandOptions) => {
      events.push(command);
      envs.push(options.env);
      return results.shift()!;
    }),
  };
  return { deps, events, envs, stop };
}

describe('rehearse', () => {
  it('runs the check, upgrades the same network, and runs the check again', async () => {
    const { deps, events, envs, stop } = fakes(ok, ok);

    const result = await rehearse(OPTS, deps);

    expect(result.verdict).toBe('PASSED');
    expect(events).toEqual(['ready 29', 'my-check', 'upgrade 30', 'ready 30', 'my-check']);
    expect(deps.start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(envs[0]).toMatchObject({ PREFLIGHT_PHASE: 'before', PREFLIGHT_PROTOCOL: '29' });
    expect(envs[1]).toMatchObject({
      PREFLIGHT_PHASE: 'after',
      PREFLIGHT_PROTOCOL: '30',
      PREFLIGHT_LEDGER: String(result.after!.ledger),
      STELLAR_RPC_URL: 'http://rpc',
      STELLAR_HORIZON_URL: 'http://horizon',
      STELLAR_FRIENDBOT_URL: 'http://friendbot',
      STELLAR_NETWORK_PASSPHRASE: 'pass',
    });
  });

  it('gives setup and both checks the same state directory, and removes it afterwards', async () => {
    const { deps, events, envs } = fakes(ok, ok, ok);

    await rehearse({ ...OPTS, setup: 'my-setup' }, deps);

    expect(events).toEqual([
      'ready 29',
      'my-setup',
      'ready 29',
      'my-check',
      'upgrade 30',
      'ready 30',
      'my-check',
    ]);
    const dirs = new Set(envs.map((env) => env.PREFLIGHT_STATE_DIR));
    expect(dirs.size).toBe(1);
    expect(existsSync([...dirs][0]!)).toBe(false);
  });

  it('is BROKE when the check passes before the upgrade and fails after it', async () => {
    const { deps } = fakes(ok, failed);

    const result = await rehearse(OPTS, deps);

    expect(result.verdict).toBe('BROKE');
    expect(result.reason).toMatch(/failed \(exit code 1\) after upgrading to 30/);
    expect(result.after?.outputTail).toBe('boom');
  });

  it('is BROKE when the check hangs after the upgrade', async () => {
    const { deps } = fakes(ok, { ...ok, exitCode: null, timedOut: true });

    const result = await rehearse(OPTS, deps);

    expect(result.verdict).toBe('BROKE');
    expect(result.reason).toMatch(/timed out after upgrading/);
  });

  it('is ERROR, and never upgrades, when the check already fails', async () => {
    const { deps, stop } = fakes(failed);

    const result = await rehearse(OPTS, deps);

    expect(result.verdict).toBe('ERROR');
    expect(result.reason).toMatch(/says nothing about protocol 30/);
    expect(deps.requestUpgrade).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('is ERROR when setup fails, with its output', async () => {
    const { deps, events } = fakes(failed);

    const result = await rehearse({ ...OPTS, setup: 'my-setup' }, deps);

    expect(result.verdict).toBe('ERROR');
    expect(result.reason).toContain('boom');
    expect(events).toEqual(['ready 29', 'my-setup']);
  });

  it('is ERROR when the network never moves to the new protocol', async () => {
    const { deps, stop } = fakes(ok);
    vi.mocked(deps.readyLedger)
      .mockResolvedValueOnce(100)
      .mockRejectedValueOnce(new Error('The network never reached protocol 30.'));
    vi.mocked(deps.requestUpgrade).mockResolvedValueOnce('{"exception":"unsupported"}');

    const result = await rehearse(OPTS, deps);

    expect(result.verdict).toBe('ERROR');
    expect(result.reason).toBe(
      'The network never reached protocol 30. stellar-core answered: {"exception":"unsupported"}'
    );
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('is ERROR when the network cannot be started', async () => {
    const { deps } = fakes();
    vi.mocked(deps.start).mockRejectedValueOnce(new Error('Network never became healthy'));

    const result = await rehearse(OPTS, deps);

    expect(result.verdict).toBe('ERROR');
    expect(result.reason).toBe('Network never became healthy');
  });
});
