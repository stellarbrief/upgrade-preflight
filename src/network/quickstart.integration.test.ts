import { createServer, type AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { isDockerAvailable } from './docker-available.js';
import { runDocker, startQuickstart } from './quickstart.js';

const IMAGE = 'stellar/quickstart:v672-b1475.1-latest';
const NAME = 'upgrade-preflight-it-port-taken';
const dockerAvailable = await isDockerAvailable();

describe('startQuickstart (integration)', () => {
  const blocker = createServer();

  afterAll(async () => {
    blocker.close();
    if (dockerAvailable) await runDocker(['rm', '-f', NAME]).catch(() => {});
  });

  it.skipIf(!dockerAvailable)(
    'leaves no container behind when the port is already taken',
    async () => {
      await new Promise<void>((resolve) => blocker.listen(0, '0.0.0.0', resolve));
      const { port } = blocker.address() as AddressInfo;

      await expect(
        startQuickstart({ containerName: NAME, hostPort: port, image: IMAGE })
      ).rejects.toThrow(/docker run/);

      // A container left here holds the name, so every later run would be refused.
      const left = await runDocker(['ps', '-a', '--filter', `name=${NAME}`, '--format', '{{.Status}}']);
      expect(left).toBe('');
    },
    600_000
  );
});
