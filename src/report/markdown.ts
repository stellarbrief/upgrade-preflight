import type { RunDiff, ScenarioDiff, Verdict } from '../diff/types.js';
import { changedValues } from './changes.js';

const VERDICT_EMOJI: Record<Verdict, string> = {
  SAME: '✅',
  COSTS_CHANGED: '⚠️',
  UNEXPECTED: '❓',
  BEHAVIOR_CHANGED: '🔶',
  BROKE: '❌',
  ERROR: '🛑',
};

export function toMarkdown(diff: RunDiff): string {
  const lines: string[] = [];

  lines.push(
    `# Upgrade Preflight: protocol ${diff.fromProtocol} → ${diff.toProtocol}`,
    '',
    `**Overall verdict: ${VERDICT_EMOJI[diff.overallVerdict]} ${diff.overallVerdict}**`,
    ''
  );
  if (diff.image) {
    lines.push(`Quickstart image: \`${diff.image}\``, '');
  }

  lines.push('| Scenario | Verdict | Baseline | Target | Notes |', '| --- | --- | --- | --- | --- |');
  for (const scenario of diff.scenarios) {
    lines.push(
      `| ${scenario.scenario} | ${VERDICT_EMOJI[scenario.verdict]} ${scenario.verdict} | ${summarizeSide(
        scenario.baseline.success
      )} | ${summarizeSide(scenario.target.success)} | ${scenario.reason.replace(/\|/g, '\\|')} |`
    );
  }
  lines.push('');

  for (const scenario of diff.scenarios) {
    lines.push(...changedValues(scenario));
    if (scenario.resourceDeltas.length === 0) continue;
    lines.push(`### ${scenario.scenario} — resource usage`, '', '| Metric | Baseline | Target | Δ |', '| --- | --- | --- | --- |');
    for (const delta of scenario.resourceDeltas) {
      const pct = delta.percentChange === null ? 'from zero' : `${delta.percentChange >= 0 ? '+' : ''}${delta.percentChange.toFixed(1)}%`;
      lines.push(`| ${delta.metric} | ${delta.baseline} | ${delta.target} | ${pct} |`);
    }
    lines.push('');
  }

  lines.push('## What to do next', '', nextStepsFor(diff), '');
  lines.push(
    '## What this does not prove',
    '',
    `This report covers only the ${diff.scenarios.length} scenario(s) defined in the config. ` +
      'Any contract code path not exercised by a scenario is untested and not covered by this verdict.',
    ''
  );

  return lines.join('\n');
}

function summarizeSide(success: boolean): string {
  return success ? 'ok' : 'failed';
}

function nextStepsFor(diff: RunDiff): string {
  switch (diff.overallVerdict) {
    case 'SAME':
      return 'No action needed for the scenarios tested. Consider adding more scenarios to widen coverage before the real upgrade vote.';
    case 'COSTS_CHANGED':
      return 'Behavior is unchanged, but resource usage or fees moved beyond the threshold. Review the affected scenarios above and re-check your fee assumptions before the upgrade.';
    case 'UNEXPECTED':
      return 'At least one scenario did not do what the config expects, although the two protocols agree. Check the contract or the config: an unchanged failure is still a failure.';
    case 'BEHAVIOR_CHANGED':
      return 'At least one scenario gave a different result on the target protocol. The values or errors are shown above. First rule out the call itself: the two networks run at different times, so a result that depends on the time, the ledger number or random numbers differs without any protocol change. A real change can break callers who depend on the current behavior.';
    case 'BROKE':
      return 'At least one scenario that passed on the current protocol fails on the target protocol. The network will upgrade whether or not your contract is ready, so fix this, or decide that you can accept it, before the upgrade date.';
    case 'ERROR':
      return 'At least one scenario has no result to compare, so this says nothing about how the upgrade affects it. The notes say why: the network did not answer, or it refused the call on the baseline protocol too. Fix that and run again.';
  }
}

export function scenarioDetail(scenario: ScenarioDiff): string {
  return [
    `### ${scenario.scenario}`,
    '',
    `Verdict: ${scenario.verdict}`,
    '',
    scenario.reason,
  ].join('\n');
}
