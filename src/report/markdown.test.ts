import { describe, expect, it } from 'vitest';
import { diffRun } from '../diff/engine.js';
import type { ScenarioResult } from '../diff/types.js';
import { toMarkdown } from './markdown.js';

function ok(name: string): ScenarioResult {
  return {
    scenario: name,
    status: 'ok',
    success: true,
    returnValue: 1,
    contractError: null,
    events: [],
    resources: { instructions: 100, diskReadBytes: 10, writeBytes: 5, readEntries: 1, writeEntries: 1 },
    minResourceFee: '100',
  };
}

describe('toMarkdown', () => {
  it('includes the untested-paths disclaimer', () => {
    const run = diffRun(27, 28, [ok('a')], [ok('a')], () => 5);
    const markdown = toMarkdown(run);
    expect(markdown).toContain('not covered');
  });

  it('includes the overall verdict prominently', () => {
    const run = diffRun(27, 28, [ok('a')], [ok('a')], () => 5);
    const markdown = toMarkdown(run);
    expect(markdown).toContain('Overall verdict: ✅ SAME');
  });

  it('names the quickstart image when one is recorded, and omits the line otherwise', () => {
    const run = diffRun(27, 28, [ok('a')], [ok('a')], () => 5);
    expect(toMarkdown({ ...run, image: 'stellar/quickstart:v672-b1475.1-latest' })).toContain(
      'Quickstart image: `stellar/quickstart:v672-b1475.1-latest`'
    );
    expect(toMarkdown(run)).not.toContain('Quickstart image');
  });

  it('lists every scenario in the table', () => {
    const run = diffRun(27, 28, [ok('a'), ok('b')], [ok('a'), ok('b')], () => 5);
    const markdown = toMarkdown(run);
    expect(markdown).toContain('| a |');
    expect(markdown).toContain('| b |');
  });

  it('shows the old and new return value and the costs of a call whose behavior changed', () => {
    const run = diffRun(27, 28, [ok('a')], [{ ...ok('a'), returnValue: 2 }], () => 5);
    const markdown = toMarkdown(run);
    expect(markdown).toContain('### a — what changed\n\nReturn value:\n\n```diff\n- 1\n+ 2\n```');
    expect(markdown).toContain('### a — resource usage');
  });

  it('does not tell a developer to hold back an upgrade they do not control', () => {
    const failed = { ...ok('a'), success: false, contractError: 'trapped' };
    const markdown = toMarkdown(diffRun(27, 28, [ok('a')], [failed], () => 5));
    expect(markdown).toContain('before the upgrade date');
    expect(markdown).not.toMatch(/do not upgrade/i);
  });

  it('never claims success beyond what was tested', () => {
    const run = diffRun(27, 28, [ok('a')], [ok('a')], () => 5);
    const markdown = toMarkdown(run);
    expect(markdown.toLowerCase()).not.toMatch(/your contract is fine/);
  });
});
