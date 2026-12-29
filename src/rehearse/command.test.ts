import { describe, expect, it } from 'vitest';
import { runCommand } from './command.js';

const base = { cwd: process.cwd(), env: process.env, timeoutMs: 20_000 };

// These start real processes, which can take over the default 5 seconds on a busy machine.
describe('runCommand', { timeout: 30_000 }, () => {
  it('reports success with the output', async () => {
    const result = await runCommand('node -e "console.log(\'hello\')"', base);
    expect(result).toMatchObject({ exitCode: 0, timedOut: false, outputTail: 'hello' });
  });

  it('reports the exit code and keeps stderr', async () => {
    const result = await runCommand('node -e "console.error(\'bad\'); process.exit(3)"', base);
    expect(result).toMatchObject({ exitCode: 3, outputTail: 'bad' });
  });

  it('passes the environment through', async () => {
    const result = await runCommand('node -e "console.log(process.env.PREFLIGHT_PHASE)"', {
      ...base,
      env: { ...process.env, PREFLIGHT_PHASE: 'after' },
    });
    expect(result.outputTail).toBe('after');
  });

  it('keeps only the last lines of long output', async () => {
    const result = await runCommand('node -e "for (let i = 1; i <= 100; i++) console.log(i)"', base);
    const lines = result.outputTail.split('\n').map((line) => line.trim());
    expect(lines).toHaveLength(30);
    expect(lines.at(-1)).toBe('100');
  });

  it('kills a command that runs too long, including what it started', async () => {
    const started = Date.now();
    // The first node starts a second one that holds the output open for a minute.
    const result = await runCommand(
      'node -e "require(\'child_process\').spawnSync(process.execPath, [\'-e\', \'setTimeout(()=>{},60000)\'], {stdio: \'inherit\'})"',
      { ...base, timeoutMs: 1_000 }
    );
    expect(result).toMatchObject({ exitCode: null, timedOut: true });
    expect(Date.now() - started).toBeLessThan(20_000);
  }, 30_000);

  it('stops the command when aborted', async () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 500);
    const result = await runCommand('node -e "setTimeout(()=>{},60000)"', {
      ...base,
      signal: controller.signal,
    });
    expect(result.exitCode).not.toBe(0);
    expect(result.timedOut).toBe(false);
  }, 30_000);
});
