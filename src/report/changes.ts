import { scValToNative, xdr } from '@stellar/stellar-sdk';
import type { ScenarioDiff } from '../diff/types.js';

const MAX_LENGTH = 300;
const MAX_EVENTS = 5;

/** The old and new values behind a `BEHAVIOR_CHANGED` verdict, as Markdown. Empty when a call
 * failed on either side: the reason already quotes those errors. */
export function changedValues(diff: ScenarioDiff): string[] {
  const { baseline, target } = diff;
  if (diff.verdict !== 'BEHAVIOR_CHANGED' || !baseline.success || !target.success) return [];

  const lines: string[] = [];
  const before = show(baseline.returnValue);
  const after = show(target.returnValue);
  if (before !== after) {
    lines.push('Return value:', '', ...diffBlock(...cutToDifference(before, after)), '');
  }

  const removed = without(baseline.events, target.events);
  const added = without(target.events, baseline.events);
  if (removed.length + added.length > 0) {
    lines.push('Events:', '', ...diffBlock(removed.map(showEvent), added.map(showEvent)), '');
  } else if (baseline.events.some((event, i) => event !== target.events[i])) {
    lines.push('The same events were emitted in a different order.', '');
  }

  return lines.length === 0 ? [] : [`### ${diff.scenario} — what changed`, '', ...lines];
}

function diffBlock(removed: string[], added: string[]): string[] {
  const side = (sign: string, values: string[]) => {
    const shown = values.slice(0, MAX_EVENTS).map((value) => `${sign} ${value}`);
    const hidden = values.length - shown.length;
    return hidden > 0 ? [...shown, `${sign} (${hidden} more, see the JSON report)`] : shown;
  };
  return ['```diff', ...side('-', removed), ...side('+', added), '```'];
}

/** The items of `list` that `other` lacks, counting repeats. */
function without(list: string[], other: string[]): string[] {
  const left = [...other];
  return list.filter((item) => {
    const at = left.indexOf(item);
    if (at === -1) return true;
    left.splice(at, 1);
    return false;
  });
}

/** One line of JSON. Big integers end in `n`, as in the JSON report; bytes are shown as hex. */
function show(value: unknown): string {
  return String(
    JSON.stringify(value, function (this: Record<string, unknown>, key, converted: unknown) {
      // Read the original: a Buffer has already been turned into an object of numbers here.
      const original = this[key];
      if (original instanceof Uint8Array) return `0x${Buffer.from(original).toString('hex')}`;
      return typeof original === 'bigint' ? `${original}n` : converted;
    })
  );
}

function showEvent(base64: string): string {
  try {
    const { event } = xdr.DiagnosticEvent.fromXDR(base64, 'base64');
    const { topics, data } = event.body.v0;
    const text = `${event.type.name} ${show(topics.map(scValToNative))} ${show(scValToNative(data))}`;
    return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}… (cut)` : text;
  } catch {
    // Worth showing even if this SDK cannot decode it, for example a type from a newer protocol.
    return `not decoded: ${base64}`;
  }
}

/** Shortens two long values to the part around their first difference, so that cutting them never
 * makes them look equal. */
function cutToDifference(a: string, b: string): [string[], string[]] {
  let at = 0;
  while (at < a.length && a[at] === b[at]) at += 1;
  const start = Math.max(0, at - 40);
  const cut = (text: string) => {
    const end = start + MAX_LENGTH;
    return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
  };
  return a.length <= MAX_LENGTH && b.length <= MAX_LENGTH ? [[a], [b]] : [[cut(a)], [cut(b)]];
}
