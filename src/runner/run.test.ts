import { Account, Keypair, StrKey, rpc, scValToNative } from '@stellar/stellar-sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseConfig } from '../config/loader.js';
import { createIdentities } from '../sdk/accounts.js';
import { signAuthorizations } from '../sdk/auth.js';
import { simulate } from '../sdk/simulate.js';
import { RejectedByNetworkError, deployContract, submitAndWait } from '../sdk/deploy.js';
import { runAgainstProtocol } from './run.js';

const stop = vi.hoisted(() => vi.fn(async () => {}));

vi.mock('../network/quickstart.js', () => ({
  startQuickstart: async () => ({
    rpcUrl: 'http://localhost:1/rpc',
    networkPassphrase: 'test',
    stop,
  }),
}));
vi.mock('../network/protocol-check.js', () => ({ waitForLedgerProtocol: async () => {} }));
vi.mock('../sdk/accounts.js', async (original) => ({
  ...(await original<typeof import('../sdk/accounts.js')>()),
  createFundedAccount: async (_url: string, keypair: Keypair) => ({
    keypair,
    publicKey: keypair.publicKey(),
  }),
}));
vi.mock('../sdk/simulate.js', () => ({ simulate: vi.fn() }));
vi.mock('../sdk/auth.js', () => ({ signAuthorizations: vi.fn(async () => []) }));
vi.mock('../sdk/deploy.js', async (original) => ({
  ...(await original<typeof import('../sdk/deploy.js')>()),
  deployContract: vi.fn(),
  submitAndWait: vi.fn(),
}));

const succeeded = {
  success: true,
  returnValue: 1,
  contractError: null,
  events: [],
  resources: null,
  minResourceFee: '1',
  auth: [],
};
const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 7));
const wasm = './examples/wasm/counter.wasm';
const config = parseConfig({
  contracts: [
    { name: 'first', wasm },
    { name: 'second', wasm },
  ],
  scenarios: [
    { name: 'on-first', contract: 'first', function: 'get' },
    { name: 'on-second', contract: 'second', function: 'increment', submit: true },
  ],
});
const run = () =>
  runAgainstProtocol(config, {
    hostPort: 1,
    containerName: 'c',
    protocolVersion: 30,
    configDir: process.cwd(),
    identities,
  });
const identities = createIdentities(config.accounts);

beforeEach(() => {
  stop.mockClear();
  vi.mocked(deployContract).mockReset().mockResolvedValue(CONTRACT_ID);
  vi.mocked(submitAndWait).mockReset().mockResolvedValue(undefined);
  vi.mocked(simulate).mockReset().mockResolvedValue(succeeded);
  vi.mocked(signAuthorizations).mockClear();
  vi.spyOn(rpc.Server.prototype, 'getLatestLedger').mockResolvedValue({ sequence: 40 } as never);
  vi.spyOn(rpc.Server.prototype, 'getAccount').mockImplementation(async (id) => new Account(id, '1'));
  vi.spyOn(rpc.Server.prototype, 'prepareTransaction').mockImplementation(async (tx) => tx as never);
});

describe('runAgainstProtocol', () => {
  it('marks only the scenarios of a contract the network would not deploy', async () => {
    vi.mocked(deployContract).mockRejectedValueOnce(new RejectedByNetworkError('HostError'));

    const [first, second] = await run();

    expect(first).toMatchObject({ status: 'error', rejected: 'deployment' });
    expect(first?.toolError).toBe('Contract "first" could not be deployed. HostError');
    expect(second).toMatchObject({ status: 'ok', success: true });
  });

  describe('contract arguments', () => {
    const linked = parseConfig({
      contracts: [
        { name: 'token', wasm },
        { name: 'pool', wasm, constructorArgs: [{ type: 'contract', value: 'token' }] },
        { name: 'other', wasm },
      ],
      scenarios: [
        { name: 'on-pool', contract: 'pool', function: 'get' },
        {
          name: 'passes-token',
          contract: 'other',
          function: 'get',
          args: [{ type: 'contract', value: 'token' }],
        },
        { name: 'unrelated', contract: 'other', function: 'get' },
      ],
    });
    const runLinked = () =>
      runAgainstProtocol(linked, {
        hostPort: 1,
        containerName: 'c',
        protocolVersion: 30,
        configDir: process.cwd(),
        identities,
      });

    it('gives a constructor the address of the contract it names', async () => {
      await runLinked();

      const [, , , , poolArgs] = vi.mocked(deployContract).mock.calls[1]!;
      expect(poolArgs!.map((arg) => scValToNative(arg))).toEqual([CONTRACT_ID]);
    });

    it('marks everything that needs a refused contract, and nothing else', async () => {
      vi.mocked(deployContract).mockRejectedValueOnce(new RejectedByNetworkError('HostError'));

      const [onPool, passesToken, unrelated] = await runLinked();

      expect(onPool).toMatchObject({
        rejected: 'deployment',
        toolError:
          'Contract "pool" could not be deployed. It needs contract "token", which could not be deployed. HostError',
      });
      expect(passesToken).toMatchObject({
        rejected: 'deployment',
        toolError: 'The call needs contract "token", which could not be deployed. HostError',
      });
      expect(unrelated).toMatchObject({ status: 'ok' });
      // The pool was never attempted: there is no address to give it.
      expect(deployContract).toHaveBeenCalledTimes(2);
    });
  });

  it('uses the same deployer and contract addresses each time it is given the same keypairs', async () => {
    await run();
    await run();

    const seen = vi
      .mocked(deployContract)
      .mock.calls.map(([, , deployer, , , salt]) => `${deployer.publicKey()} ${Buffer.from(salt).toString('hex')}`);
    expect(seen.slice(2)).toEqual(seen.slice(0, 2));
    // Two contracts from one wasm still get different addresses.
    expect(seen[0]).not.toBe(seen[1]);
  });

  describe('signers', () => {
    const signed = parseConfig({
      contracts: [{ name: 'auth', wasm }],
      accounts: ['default', 'bob'],
      scenarios: [{ name: 's', contract: 'auth', function: 'f', signers: ['bob'], submit: true }],
    });
    const runSigned = () =>
      runAgainstProtocol(signed, {
        hostPort: 1,
        containerName: 'c',
        protocolVersion: 30,
        configDir: process.cwd(),
        identities: createIdentities(signed.accounts),
      });
    const modes = () => vi.mocked(simulate).mock.calls.map(([, , mode]) => mode);

    it('signs what the call asks for, then has the network check the signatures', async () => {
      await runSigned();

      expect(modes()).toEqual([undefined, 'enforce']);
      const [, signers, validUntil] = vi.mocked(signAuthorizations).mock.calls[0]!;
      expect(signers).toHaveLength(1);
      expect(validUntil).toBe(140);
    });

    it('reports a refused signature check as a failed call, and does not submit it', async () => {
      vi.mocked(simulate)
        .mockResolvedValueOnce(succeeded)
        .mockResolvedValueOnce({ ...succeeded, success: false, contractError: 'Error(Auth, InvalidAction)' });

      const [result] = await runSigned();

      expect(result).toMatchObject({ status: 'ok', success: false, contractError: 'Error(Auth, InvalidAction)' });
      expect(submitAndWait).not.toHaveBeenCalled();
    });

    it('leaves a call that fails before any signature alone', async () => {
      vi.mocked(simulate).mockResolvedValue({ ...succeeded, success: false, contractError: 'boom' });

      await runSigned();

      expect(modes()).toEqual([undefined]);
      expect(signAuthorizations).not.toHaveBeenCalled();
    });

    it('does not check authorization for a scenario without signers', async () => {
      await run();

      expect(signAuthorizations).not.toHaveBeenCalled();
      expect(modes()).toEqual([undefined, undefined]);
    });
  });

  it('marks a submitted transaction the ledger refused', async () => {
    vi.mocked(submitAndWait).mockRejectedValueOnce(new RejectedByNetworkError('trapped'));

    const [, second] = await run();

    expect(second).toMatchObject({ status: 'error', rejected: 'transaction', toolError: 'trapped' });
  });

  it('does not call a transaction that got no answer refused', async () => {
    vi.mocked(submitAndWait).mockRejectedValueOnce(new Error('status=NOT_FOUND'));

    const [, second] = await run();

    expect(second?.status).toBe('error');
    expect(second).not.toHaveProperty('rejected');
  });

  it('still stops, and removes the network, when deploying gets no answer', async () => {
    vi.mocked(deployContract).mockRejectedValueOnce(new Error('fetch failed'));

    await expect(run()).rejects.toThrow('fetch failed');
    expect(stop).toHaveBeenCalledOnce();
  });
});
