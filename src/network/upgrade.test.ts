import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as childProcess from 'node:child_process';
import type { QuickstartNetwork } from './quickstart.js';
import { parseCoreLedger, readyLedger, requestProtocolUpgrade } from './upgrade.js';

vi.mock('node:child_process', () => ({ spawn: vi.fn() }));

function dockerPrints(stdout: string) {
  return () => {
    const child = new EventEmitter() as EventEmitter & {
      stdout: EventEmitter;
      stderr: EventEmitter;
    };
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    queueMicrotask(() => {
      child.stdout.emit('data', Buffer.from(stdout));
      child.emit('close', 0);
    });
    return child;
  };
}

const info = (version: number, num: number) => JSON.stringify({ info: { ledger: { version, num } } });

const NETWORK: QuickstartNetwork = {
  containerName: 'net',
  rpcUrl: 'http://localhost:8000/rpc',
  friendbotUrl: 'http://localhost:8000/friendbot',
  horizonUrl: 'http://localhost:8000',
  networkPassphrase: 'x',
  stop: async () => {},
};

/** RPC and Horizon each report the next number in their list, then stay on the last one. */
function stubServices(rpc: number[], horizon: number[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const list = url.endsWith('/rpc') ? rpc : horizon;
      const sequence = list.length > 1 ? list.shift()! : list[0]!;
      return new Response(
        JSON.stringify(
          url.endsWith('/rpc') ? { result: { sequence } } : { history_latest_ledger: sequence }
        )
      );
    })
  );
}

const fast = { intervalMs: 1, timeoutMs: 200 };

beforeEach(() => vi.mocked(childProcess.spawn).mockReset());
afterEach(() => vi.unstubAllGlobals());

describe('parseCoreLedger', () => {
  it('reads the ledger version and number', () => {
    expect(parseCoreLedger(info(30, 200))).toEqual({ version: 30, sequence: 200 });
  });

  it('rejects an answer that is not JSON', () => {
    expect(() => parseCoreLedger('502 Bad Gateway')).toThrow(/did not return JSON/);
  });

  it('rejects JSON without a ledger', () => {
    expect(() => parseCoreLedger('{"info":{}}')).toThrow(/no ledger version/);
  });
});

describe('requestProtocolUpgrade', () => {
  it('arms the upgrade through stellar-core inside the container', async () => {
    vi.mocked(childProcess.spawn).mockImplementationOnce(dockerPrints('') as never);

    await requestProtocolUpgrade('net', 30);

    const [command, args] = vi.mocked(childProcess.spawn).mock.calls[0]!;
    expect(command).toBe('docker');
    expect(args).toEqual([
      'exec',
      'net',
      'curl',
      '-s',
      '--max-time',
      '10',
      'http://localhost:11626/upgrades?mode=set&upgradetime=1970-01-01T00:00:00Z&protocolversion=30',
    ]);
  });
});

describe('readyLedger', () => {
  it('waits for the protocol, then for RPC and Horizon to reach the ledgers after it', async () => {
    vi.mocked(childProcess.spawn)
      .mockImplementationOnce(dockerPrints(info(29, 99)) as never)
      .mockImplementationOnce(dockerPrints(info(30, 100)) as never);
    stubServices([100, 102], [99, 101, 102]);

    // A long deadline: this one is meant to succeed, and a busy machine can take over 200 ms.
    await expect(readyLedger(NETWORK, 30, 2, { ...fast, timeoutMs: 4_000 })).resolves.toBe(102);
    expect(childProcess.spawn).toHaveBeenCalledTimes(2);
  });

  it('says which protocol the network is stuck on', async () => {
    vi.mocked(childProcess.spawn).mockImplementation(dockerPrints(info(29, 100)) as never);

    await expect(readyLedger(NETWORK, 30, 0, fast)).rejects.toThrow(
      /never reached protocol 30; its ledger reports protocol 29/
    );
  });

  it('fails when Horizon never catches up, rather than letting a check run against it', async () => {
    vi.mocked(childProcess.spawn).mockImplementation(dockerPrints(info(30, 100)) as never);
    stubServices([200], [50]);

    await expect(readyLedger(NETWORK, 30, 2, fast)).rejects.toThrow(/RPC 200, Horizon 50/);
  });
});
