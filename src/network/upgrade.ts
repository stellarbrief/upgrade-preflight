/** Upgrades a network that is already running, and waits until it is safe to talk to it. */
import { runDocker, type QuickstartNetwork } from './quickstart.js';

/** stellar-core's own HTTP port. It is not published to the host, so it is reached with
 * `docker exec` from inside the quickstart container. */
const CORE_HTTP = 'http://localhost:11626';

export interface CoreLedger {
  version: number;
  sequence: number;
}

export function parseCoreLedger(text: string): CoreLedger {
  let ledger: unknown;
  try {
    ledger = (JSON.parse(text) as { info?: { ledger?: unknown } }).info?.ledger;
  } catch {
    throw new Error(`stellar-core /info did not return JSON: ${text.slice(0, 200)}`);
  }
  const { version, num } = (ledger ?? {}) as { version?: unknown; num?: unknown };
  if (typeof version !== 'number' || typeof num !== 'number') {
    throw new Error(`stellar-core /info has no ledger version and number: ${text.slice(0, 200)}`);
  }
  return { version, sequence: num };
}

function coreGet(containerName: string, path: string): Promise<string> {
  return runDocker(['exec', containerName, 'curl', '-s', '--max-time', '10', `${CORE_HTTP}${path}`]);
}

export async function readCoreLedger(containerName: string): Promise<CoreLedger> {
  return parseCoreLedger(await coreGet(containerName, '/info'));
}

/** Arms a protocol upgrade that stellar-core applies on its next ledger. */
export function requestProtocolUpgrade(containerName: string, protocol: number): Promise<string> {
  return coreGet(
    containerName,
    `/upgrades?mode=set&upgradetime=1970-01-01T00:00:00Z&protocolversion=${protocol}`
  );
}

export interface PollOptions {
  timeoutMs?: number;
  intervalMs?: number;
}

/** Polls `read` until `done` accepts the value. A read that throws is retried. */
export async function waitUntil<T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
  describe: (last: T | undefined, lastError: string | undefined) => string,
  opts: PollOptions = {}
): Promise<T> {
  const deadline = Date.now() + (opts.timeoutMs ?? 300_000);
  let last: T | undefined;
  let lastError: string | undefined;
  for (;;) {
    try {
      last = await read();
      if (done(last)) return last;
    } catch (err) {
      lastError = (err as Error).message;
    }
    if (Date.now() >= deadline) throw new Error(describe(last, lastError));
    await new Promise((resolve) => setTimeout(resolve, opts.intervalMs ?? 2_000));
  }
}

/** The newest ledger RPC has ingested. Read as plain JSON on purpose: decoding ledger XDR with
 * this tool's own SDK would make the tool depend on that SDK knowing the newer protocol. */
export async function rpcLatestSequence(rpcUrl: string): Promise<number> {
  const response = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLatestLedger' }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await response.json()) as { result?: { sequence?: number } };
  if (typeof body.result?.sequence !== 'number') throw new Error('RPC returned no latest ledger');
  return body.result.sequence;
}

export async function horizonLatestSequence(horizonUrl: string): Promise<number> {
  const response = await fetch(horizonUrl, { signal: AbortSignal.timeout(10_000) });
  const body = (await response.json()) as { history_latest_ledger?: number };
  if (typeof body.history_latest_ledger !== 'number') {
    throw new Error('Horizon returned no latest ledger');
  }
  return body.history_latest_ledger;
}

/**
 * Waits until the network's ledgers are on `protocol`, `extraLedgers` more have closed, and both
 * RPC and Horizon can see that far. Returns that ledger sequence.
 *
 * The wait for RPC and Horizon matters: a check run while they lag behind would fail for a reason
 * that has nothing to do with the upgrade.
 */
export async function readyLedger(
  network: QuickstartNetwork,
  protocol: number,
  extraLedgers: number,
  opts: PollOptions = {}
): Promise<number> {
  const first = await waitUntil(
    () => readCoreLedger(network.containerName),
    (ledger) => ledger.version === protocol,
    (last, error) =>
      last
        ? `The network never reached protocol ${protocol}; its ledger reports protocol ${last.version}.`
        : `Could not read the network's ledger: ${error}`,
    opts
  );
  const target = first.sequence + extraLedgers;
  await waitUntil(
    () =>
      Promise.all([rpcLatestSequence(network.rpcUrl), horizonLatestSequence(network.horizonUrl)]),
    ([rpcSeen, horizonSeen]) => rpcSeen >= target && horizonSeen >= target,
    (last, error) =>
      `RPC and Horizon did not both reach ledger ${target}` +
      (last ? ` (RPC ${last[0]}, Horizon ${last[1]}).` : `: ${error}`),
    opts
  );
  return target;
}
