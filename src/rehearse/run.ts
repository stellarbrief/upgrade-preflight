/**
 * Rehearses an upgrade on one network: the check runs, the running network is upgraded, and the
 * same check runs again against the same accounts, contracts and data.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  startQuickstart,
  type QuickstartNetwork,
  type QuickstartOptions,
} from '../network/quickstart.js';
import { readyLedger, requestProtocolUpgrade } from '../network/upgrade.js';
import { runCommand, type CommandResult } from './command.js';

export type RehearsalVerdict = 'PASSED' | 'BROKE' | 'ERROR';

export interface CheckRun extends CommandResult {
  protocol: number;
  /** A ledger closed on that protocol, visible to RPC and Horizon when the check started. */
  ledger: number;
}

export interface Rehearsal {
  fromProtocol: number;
  toProtocol: number;
  image: string;
  setupCommand: string | null;
  checkCommand: string;
  before: CheckRun | null;
  after: CheckRun | null;
  verdict: RehearsalVerdict;
  reason: string;
}

export interface RehearsalOptions {
  from: number;
  to: number;
  image: string;
  hostPort: number;
  containerName: string;
  setup?: string;
  check: string;
  cwd: string;
  startTimeoutMs: number;
  checkTimeoutMs: number;
  signal?: AbortSignal;
  log?: (line: string) => void;
  onOutput?: (chunk: string) => void;
}

export interface RehearsalDeps {
  start: (opts: QuickstartOptions) => Promise<QuickstartNetwork>;
  readyLedger: typeof readyLedger;
  requestUpgrade: typeof requestProtocolUpgrade;
  run: typeof runCommand;
}

const DEFAULT_DEPS: RehearsalDeps = {
  start: startQuickstart,
  readyLedger,
  requestUpgrade: requestProtocolUpgrade,
  run: runCommand,
};

/** Ledgers to let close after the upgrade, so the check sees ledgers produced by the new rules
 * and not only the one that carried the upgrade. */
const LEDGERS_AFTER_UPGRADE = 2;

export async function rehearse(
  opts: RehearsalOptions,
  deps: RehearsalDeps = DEFAULT_DEPS
): Promise<Rehearsal> {
  const log = opts.log ?? (() => {});
  const result: Rehearsal = {
    fromProtocol: opts.from,
    toProtocol: opts.to,
    image: opts.image,
    setupCommand: opts.setup ?? null,
    checkCommand: opts.check,
    before: null,
    after: null,
    verdict: 'ERROR',
    reason: '',
  };
  const stateDir = await mkdtemp(join(tmpdir(), 'preflight-rehearse-'));
  let network: QuickstartNetwork | undefined;

  try {
    log(`Starting a network on protocol ${opts.from} (image ${opts.image})...`);
    network = await deps.start({
      containerName: opts.containerName,
      hostPort: opts.hostPort,
      protocolVersion: opts.from,
      image: opts.image,
      healthTimeoutMs: opts.startTimeoutMs,
    });
    const net = network;

    const run = (command: string, phase: string, protocol: number, ledger: number) =>
      deps.run(command, {
        cwd: opts.cwd,
        timeoutMs: opts.checkTimeoutMs,
        signal: opts.signal,
        onOutput: opts.onOutput,
        env: {
          ...process.env,
          STELLAR_RPC_URL: net.rpcUrl,
          STELLAR_HORIZON_URL: net.horizonUrl,
          STELLAR_FRIENDBOT_URL: net.friendbotUrl,
          STELLAR_NETWORK_PASSPHRASE: net.networkPassphrase,
          PREFLIGHT_PHASE: phase,
          PREFLIGHT_PROTOCOL: String(protocol),
          PREFLIGHT_LEDGER: String(ledger),
          PREFLIGHT_STATE_DIR: stateDir,
        },
      });

    let ledger = await deps.readyLedger(net, opts.from, 0);

    if (opts.setup) {
      log('Running your setup command...');
      const setup = await run(opts.setup, 'setup', opts.from, ledger);
      if (setup.exitCode !== 0) {
        result.reason = `The setup command ${howItFailed(setup)}. Nothing was upgraded.\n${setup.outputTail}`;
        return result;
      }
      // Whatever setup submitted is in a ledger by now; let RPC and Horizon catch up to it.
      ledger = await deps.readyLedger(net, opts.from, 1);
    }

    log(`Running your check on protocol ${opts.from}...`);
    result.before = { protocol: opts.from, ledger, ...(await run(opts.check, 'before', opts.from, ledger)) };
    if (result.before.exitCode !== 0) {
      result.reason =
        `The check ${howItFailed(result.before)} on protocol ${opts.from}, before any upgrade, ` +
        `so this says nothing about protocol ${opts.to}.`;
      return result;
    }

    log(`Upgrading the running network to protocol ${opts.to}...`);
    const answer = await deps.requestUpgrade(net.containerName, opts.to);
    let upgraded: number;
    try {
      upgraded = await deps.readyLedger(net, opts.to, LEDGERS_AFTER_UPGRADE);
    } catch (err) {
      const said = answer.trim() ? ` stellar-core answered: ${answer.trim().slice(0, 300)}` : '';
      throw new Error(`${(err as Error).message}${said}`, { cause: err });
    }

    log(`Running your check on protocol ${opts.to}...`);
    result.after = { protocol: opts.to, ledger: upgraded, ...(await run(opts.check, 'after', opts.to, upgraded)) };
    if (result.after.exitCode === 0) {
      result.verdict = 'PASSED';
      result.reason = `The check passed on protocol ${opts.from} and again after upgrading to ${opts.to}.`;
    } else {
      result.verdict = 'BROKE';
      result.reason = `The check passed on protocol ${opts.from} and ${howItFailed(result.after)} after upgrading to ${opts.to}.`;
    }
    return result;
  } catch (err) {
    result.reason = (err as Error).message;
    return result;
  } finally {
    await network?.stop();
    await rm(stateDir, { recursive: true, force: true });
  }
}

function howItFailed(run: CommandResult): string {
  if (run.timedOut) return 'timed out';
  return run.exitCode === null ? 'was killed' : `failed (exit code ${run.exitCode})`;
}
