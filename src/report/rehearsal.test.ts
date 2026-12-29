import { describe, expect, it } from 'vitest';
import type { Rehearsal } from '../rehearse/run.js';
import { toRehearsalJson, toRehearsalMarkdown } from './rehearsal.js';

const run = { exitCode: 0, timedOut: false, durationMs: 1500, outputTail: 'all good' };

const REHEARSAL: Rehearsal = {
  fromProtocol: 29,
  toProtocol: 30,
  image: 'stellar/quickstart:latest',
  setupCommand: null,
  checkCommand: 'npm run check',
  before: { ...run, protocol: 29, ledger: 100 },
  after: { ...run, protocol: 30, ledger: 120, exitCode: 1, outputTail: 'cannot read ledger' },
  verdict: 'BROKE',
  reason: 'The check passed on protocol 29 and failed (exit code 1) after upgrading to 30.',
};

describe('toRehearsalMarkdown', () => {
  it('shows the verdict, both runs and their output', () => {
    const markdown = toRehearsalMarkdown(REHEARSAL);

    expect(markdown).toContain('protocol 29 → 30');
    expect(markdown).toContain('❌ BROKE');
    expect(markdown).toContain('Protocol 29, ledger 100: exit code 0, 1.5 s');
    expect(markdown).toContain('Protocol 30, ledger 120: exit code 1, 1.5 s');
    expect(markdown).toContain('cannot read ledger');
    expect(markdown).toContain('What this does not prove');
  });

  it('leaves out runs that never happened', () => {
    const markdown = toRehearsalMarkdown({ ...REHEARSAL, after: null, verdict: 'ERROR' });

    expect(markdown).toContain('Before the upgrade');
    expect(markdown).not.toContain('After the upgrade');
  });

  it('keeps output containing backticks inside its code block', () => {
    const markdown = toRehearsalMarkdown({
      ...REHEARSAL,
      after: { ...REHEARSAL.after!, outputTail: '```\n# not a heading' },
    });

    expect(markdown).toContain('````\n```\n# not a heading\n````');
  });
});

describe('toRehearsalJson', () => {
  it('carries a schema version and the whole result', () => {
    const parsed = JSON.parse(toRehearsalJson(REHEARSAL));

    expect(parsed).toMatchObject({ schemaVersion: 1, kind: 'rehearsal', verdict: 'BROKE' });
    expect(parsed.after.outputTail).toBe('cannot read ledger');
  });
});
