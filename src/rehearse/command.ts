import { spawn, type ChildProcess } from 'node:child_process';

export interface CommandResult {
  /** null when the command was killed rather than exiting. */
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  /** The last lines of stdout and stderr together. */
  outputTail: string;
}

export interface CommandOptions {
  env: NodeJS.ProcessEnv;
  cwd: string;
  timeoutMs: number;
  signal?: AbortSignal;
  onOutput?: (chunk: string) => void;
}

const TAIL_LINES = 30;
const TAIL_CHARS = 20_000;
/** How long to keep reading after the shell exits, in case something it started in the
 * background still holds the output pipe open. */
const DRAIN_MS = 1_000;

/** Runs a shell command the user supplied, killing it and everything it started on timeout. */
export function runCommand(command: string, opts: CommandOptions): Promise<CommandResult> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      shell: true,
      cwd: opts.cwd,
      env: opts.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      // Its own process group, so the whole tree can be killed. Windows uses taskkill instead.
      detached: process.platform !== 'win32',
    });

    let output = '';
    const collect = (chunk: Buffer) => {
      const text = chunk.toString();
      output = (output + text).slice(-TAIL_CHARS);
      opts.onOutput?.(text);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);

    let timedOut = false;
    let drain: NodeJS.Timeout | undefined;
    let settled = false;
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, opts.timeoutMs);
    const onAbort = () => killTree(child);
    opts.signal?.addEventListener('abort', onAbort, { once: true });

    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(drain);
      opts.signal?.removeEventListener('abort', onAbort);
      child.stdout.destroy();
      child.stderr.destroy();
      resolve({
        exitCode: timedOut ? null : exitCode,
        timedOut,
        durationMs: Date.now() - started,
        outputTail: output.trimEnd().split('\n').slice(-TAIL_LINES).join('\n'),
      });
    };

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Could not start "${command}": ${err.message}`));
    });
    child.on('exit', (code) => {
      drain = setTimeout(() => finish(code), DRAIN_MS);
    });
    child.on('close', finish);
  });
}

function killTree(child: ChildProcess): void {
  if (child.pid === undefined) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    // Already gone.
  }
}
