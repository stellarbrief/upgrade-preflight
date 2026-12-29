import type { rpc } from '@stellar/stellar-sdk';
import { describe, expect, it, vi } from 'vitest';
import { submitAndWait } from './deploy.js';

const TX = {} as Parameters<rpc.Server['sendTransaction']>[0];

function server(sendStatuses: string[], finalStatus = 'SUCCESS') {
  const sendTransaction = vi.fn(async () => ({
    hash: 'abc',
    status: sendStatuses.length > 1 ? sendStatuses.shift()! : sendStatuses[0]!,
  }));
  const pollTransaction = vi.fn(async () => ({ status: finalStatus }));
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
  });
});
