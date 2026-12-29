import type { CheckRun, Rehearsal, RehearsalVerdict } from '../rehearse/run.js';

const VERDICT_EMOJI: Record<RehearsalVerdict, string> = {
  PASSED: '✅',
  BROKE: '❌',
  ERROR: '🛑',
};

export function toRehearsalMarkdown(r: Rehearsal): string {
  const lines = [
    `# Upgrade rehearsal: protocol ${r.fromProtocol} → ${r.toProtocol}`,
    '',
    `**Verdict: ${VERDICT_EMOJI[r.verdict]} ${r.verdict}**`,
    '',
    r.reason,
    '',
    `Quickstart image: \`${r.image}\``,
    '',
  ];
  if (r.setupCommand) lines.push('Setup command:', '', fenced(r.setupCommand), '');
  lines.push('Check command:', '', fenced(r.checkCommand), '');

  for (const [title, run] of [
    ['Before the upgrade', r.before],
    ['After the upgrade', r.after],
  ] as const) {
    if (run) lines.push(...section(title, run));
  }

  lines.push(
    '## What this does not prove',
    '',
    'This covers only what your check command does, on one local network, for one run. ' +
      `Smart contract resource settings stay at their protocol ${r.fromProtocol} values after the upgrade, ` +
      'so new limits or fee settings are not rehearsed. A check that fails now and then on its own ' +
      'can also show up here as `BROKE`: run it again before acting on it.',
    ''
  );
  return lines.join('\n');
}

export function toRehearsalJson(r: Rehearsal): string {
  return JSON.stringify({ schemaVersion: 1, kind: 'rehearsal', ...r }, null, 2);
}

function section(title: string, run: CheckRun): string[] {
  const outcome = run.timedOut
    ? 'timed out'
    : run.exitCode === null
      ? 'killed'
      : `exit code ${run.exitCode}`;
  return [
    `## ${title}`,
    '',
    `Protocol ${run.protocol}, ledger ${run.ledger}: ${outcome}, ${(run.durationMs / 1000).toFixed(1)} s`,
    '',
    run.outputTail ? fenced(run.outputTail) : '_No output._',
    '',
  ];
}

/** A code fence longer than any run of backticks inside, so output cannot break out of it. */
function fenced(text: string): string {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}\n${text}\n${fence}`;
}
