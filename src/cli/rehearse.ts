import { writeFile } from 'node:fs/promises';
import type { Command } from 'commander';
import { isDockerAvailable } from '../network/docker-available.js';
import { DEFAULT_IMAGE, stopQuickstart } from '../network/quickstart.js';
import { rehearse } from '../rehearse/run.js';
import { toRehearsalJson, toRehearsalMarkdown } from '../report/rehearsal.js';
import { parseCommandOption, parseIntOption } from './options.js';

const CONTAINER_NAME = 'upgrade-preflight-rehearse';

export function registerRehearse(program: Command): void {
  program
    .command('rehearse')
    .description('Upgrade one running network and run your own check before and after.')
    .requiredOption('--from <protocol>', 'protocol the network starts on', parseIntOption)
    .requiredOption('--to <protocol>', 'protocol to upgrade it to', parseIntOption)
    .requiredOption('--check <command>', 'shell command that exits 0 when your app works', parseCommandOption)
    .option('--setup <command>', 'shell command run once, before the first check', parseCommandOption)
    .option('--image <ref>', 'stellar/quickstart image to run', DEFAULT_IMAGE)
    .option('--port <port>', 'local port for the network', parseIntOption, 8000)
    .option('--start-timeout <seconds>', 'how long the network may take to start', parseIntOption, 600)
    .option('--check-timeout <seconds>', 'time limit for each command', parseIntOption, 300)
    .option('--markdown-out <path>', 'write the Markdown report to this file')
    .option('--json-out <path>', 'write the JSON report to this file')
    .action(async (options) => {
      if (options.to <= options.from) {
        console.error(`--to (${options.to}) must be higher than --from (${options.from}).`);
        process.exitCode = 1;
        return;
      }
      if (!(await isDockerAvailable())) {
        console.error('Docker is not available (docker info failed). rehearse needs Docker.');
        process.exitCode = 1;
        return;
      }

      // On Ctrl+C, kill the running command and remove the network instead of leaving it behind.
      const controller = new AbortController();
      const interrupt = () => {
        controller.abort();
        void stopQuickstart(CONTAINER_NAME).finally(() => process.exit(130));
      };
      process.once('SIGINT', interrupt);
      process.once('SIGTERM', interrupt);

      const result = await rehearse({
        from: options.from,
        to: options.to,
        image: options.image,
        hostPort: options.port,
        containerName: CONTAINER_NAME,
        setup: options.setup,
        check: options.check,
        cwd: process.cwd(),
        startTimeoutMs: options.startTimeout * 1000,
        checkTimeoutMs: options.checkTimeout * 1000,
        signal: controller.signal,
        log: (line) => console.error(line),
        onOutput: (chunk) => process.stderr.write(chunk),
      });

      process.removeListener('SIGINT', interrupt);
      process.removeListener('SIGTERM', interrupt);

      const markdown = toRehearsalMarkdown(result);
      console.log(markdown);
      if (options.markdownOut) await writeFile(options.markdownOut, markdown, 'utf8');
      if (options.jsonOut) await writeFile(options.jsonOut, toRehearsalJson(result), 'utf8');

      process.exitCode = result.verdict === 'PASSED' ? 0 : result.verdict === 'BROKE' ? 1 : 2;
    });
}
