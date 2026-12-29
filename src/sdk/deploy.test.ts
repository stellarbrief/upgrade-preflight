import { Account, Keypair, Networks, xdr, type rpc } from '@stellar/stellar-sdk';
import { describe, expect, it, vi } from 'vitest';
import { RejectedByNetworkError, deployContract, submitAndWait } from './deploy.js';

const TX = {} as Parameters<rpc.Server['sendTransaction']>[0];

// A failed contract call, as RPC returns it.
const TRAPPED = xdr.TransactionResult.fromXDR(
  'AAAAAAAAZAD/////AAAAAQAAAAAAAAAY/////gAAAAA=',
  'base64'
);

function server(sendStatuses: string[], finalStatus = 'SUCCESS') {
  const sendTransaction = vi.fn(async () => ({
    hash: 'abc',
    status: sendStatuses.length > 1 ? sendStatuses.shift()! : sendStatuses[0]!,
  }));
  const pollTransaction = vi.fn(async () => ({
    status: finalStatus,
    ...(finalStatus === 'FAILED' ? { resultXdr: TRAPPED } : {}),
  }));
  return {
    sendTransaction,
    pollTransaction,
    rpcServer: { sendTransaction, pollTransaction } as unknown as rpc.Server,
  };
}

describe('submitAndWait', () => {
  it('sends again when the node says to try later', async () => {
    const fake = server(['TRY_AGAIN_LATER', 'TRY_AGAIN_LATER', 'PENDING']);

    await submitAndWait(fake.rpcServer, TX, 1);

    expect(fake.sendTransaction).toHaveBeenCalledTimes(3);
    expect(fake.pollTransaction).toHaveBeenCalledTimes(1);
  });

  it('gives up with that reason instead of polling for a transaction nobody took', async () => {
    const fake = server(['TRY_AGAIN_LATER']);

    await expect(submitAndWait(fake.rpcServer, TX, 1)).rejects.toThrow(/TRY_AGAIN_LATER 10 times/);
    expect(fake.pollTransaction).not.toHaveBeenCalled();
  });

  it('says what the node answered when an accepted transaction does not succeed', async () => {
    const fake = server(['PENDING'], 'NOT_FOUND');

    await expect(submitAndWait(fake.rpcServer, TX, 1)).rejects.toThrow(
      /sent=PENDING, status=NOT_FOUND/
    );
    await expect(submitAndWait(fake.rpcServer, TX, 1)).rejects.not.toBeInstanceOf(
      RejectedByNetworkError
    );
  });

  it('reports a transaction that failed on the ledger as refused, with the result', async () => {
    const promise = submitAndWait(server(['PENDING'], 'FAILED').rpcServer, TX, 1);

    await expect(promise).rejects.toBeInstanceOf(RejectedByNetworkError);
    await expect(promise).rejects.toThrow(/failed on the ledger: .*trapped/);
  });
});

describe('deployContract', () => {
  const deployer = Keypair.random();

  function deployTo(simulateTransaction: () => Promise<unknown>) {
    const rpcServer = {
      getAccount: async () => new Account(deployer.publicKey(), '1'),
      simulateTransaction,
    } as unknown as rpc.Server;
    return deployContract(rpcServer, Networks.STANDALONE, deployer, new Uint8Array([1]), [], new Uint8Array(32));
  }

  it('reports a wasm the network will not take as refused', async () => {
    const promise = deployTo(async () => ({ error: 'HostError: Error(WasmVm, InvalidAction)' }));

    await expect(promise).rejects.toBeInstanceOf(RejectedByNetworkError);
    await expect(promise).rejects.toThrow(/WasmVm/);
  });

  it('does not call an unreachable network a refusal', async () => {
    const promise = deployTo(async () => {
      throw new Error('fetch failed');
    });

    await expect(promise).rejects.toThrow('fetch failed');
    await expect(promise).rejects.not.toBeInstanceOf(RejectedByNetworkError);
  });
});
