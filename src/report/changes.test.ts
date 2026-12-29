import { describe, expect, it } from 'vitest';
import { diffScenario } from '../diff/engine.js';
import type { ScenarioResult } from '../diff/types.js';
import { changedValues } from './changes.js';

/** Real events from docs/samples/openzeppelin-token-29-to-30.report.json. */
const NAME_RETURNED =
  'AAAAAQAAAAAAAAABdH0/z46ebXn7r+LA8ql6dIGdj2Eew92QIRwJ+G38iKEAAAACAAAAAAAAAAIAAAAPAAAACWZuX3JldHVybgAAAAAAAA8AAAAEbmFtZQAAAA4AAAAPUHJlZmxpZ2h0IFRva2VuAA==';
const SYMBOL_RETURNED =
  'AAAAAQAAAAAAAAABdH0/z46ebXn7r+LA8ql6dIGdj2Eew92QIRwJ+G38iKEAAAACAAAAAAAAAAIAAAAPAAAACWZuX3JldHVybgAAAAAAAA8AAAAGc3ltYm9sAAAAAAAOAAAAA1BGVAA=';

function ok(overrides: Partial<ScenarioResult> = {}): ScenarioResult {
  return {
    scenario: 'a',
    status: 'ok',
    success: true,
    returnValue: null,
    contractError: null,
    events: [],
    resources: null,
    minResourceFee: null,
    ...overrides,
  };
}

function changes(baseline: Partial<ScenarioResult>, target: Partial<ScenarioResult>): string {
  return changedValues(diffScenario(ok(baseline), ok(target), 5)).join('\n');
}

describe('changedValues', () => {
  it.each([
    ['big integers', 5000n, 4999n, '- "5000n"\n+ "4999n"'],
    ['a number that became a big integer', 1, 1n, '- 1\n+ "1n"'],
    ['nothing', null, 'x', '- null\n+ "x"'],
    ['Uint8Array', new Uint8Array([1, 255]), new Uint8Array([2]), '- "0x01ff"\n+ "0x02"'],
    ['nested values', { a: [1n] }, { a: [Buffer.from([7])] }, '- {"a":["1n"]}\n+ {"a":["0x07"]}'],
    ['text with line breaks', 'x\n```', 'y', '- "x\\n```"\n+ "y"'],
  ])('shows %s on one line each', (_what, before, after, expected) => {
    expect(changes({ returnValue: before }, { returnValue: after })).toContain(
      `Return value:\n\n\`\`\`diff\n${expected}\n\`\`\``
    );
  });

  it('cuts long values around the difference, never hiding it', () => {
    const text = changes({ returnValue: 'x'.repeat(5000) + 'A' }, { returnValue: 'x'.repeat(5000) + 'B' });
    expect(text).toMatch(/- …x+A"\n\+ …x+B"/);
    expect(text.length).toBeLessThan(400);
  });

  it('decodes the events that differ and leaves out the ones that do not', () => {
    const text = changes({ events: [NAME_RETURNED] }, { events: [NAME_RETURNED, SYMBOL_RETURNED] });
    expect(text).toContain('```diff\n+ diagnostic ["fn_return","symbol"] "PFT"\n```');
    expect(text).not.toContain('Preflight Token');
  });

  it('counts repeated events', () => {
    const text = changes({ events: [NAME_RETURNED, NAME_RETURNED] }, { events: [NAME_RETURNED] });
    expect(text.match(/^- diagnostic/gm)).toHaveLength(1);
  });

  it('says so when only the order changed', () => {
    expect(
      changes({ events: [NAME_RETURNED, SYMBOL_RETURNED] }, { events: [SYMBOL_RETURNED, NAME_RETURNED] })
    ).toContain('in a different order');
  });

  it('shows an event it cannot decode instead of failing', () => {
    expect(changes({ events: [] }, { events: ['AAAA'] })).toContain('+ not decoded: AAAA');
  });

  it('limits how many events are listed', () => {
    const text = changes({ events: [] }, { events: Array.from({ length: 8 }, () => NAME_RETURNED) });
    expect(text).toContain('+ (3 more, see the JSON report)');
  });

  it('adds nothing for an unchanged call, or one whose errors the reason already quotes', () => {
    expect(changes({}, {})).toBe('');
    expect(changes({ success: false, contractError: 'A' }, { success: false, contractError: 'B' })).toBe('');
  });
});
