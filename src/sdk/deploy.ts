import {
  Address,
  BASE_FEE,
  Keypair,
  Operation,
  TransactionBuilder,
  hash,
  rpc,
  scValToNative,
  type xdr,
} from '@stellar/stellar-sdk';

export interface DeployedContract {
  name: string;
  contractId: string;
}

/** The network answered, and the answer was no. Every other error from this module means there was
 * no usable answer, which says nothing about the contract. */
export class RejectedByNetworkError extends Error {}

/** Uploads a wasm blob, then deploys it as a new contract instance, using
 * `server.prepareTransaction` (which assembles footprint + resource fee from simulation) for
 * both steps, then waits for each submission to actually finalize. */
export async function deployContract(
  server: rpc.Server,
  networkPassphrase: string,
  deployer: Keypair,
  wasm: Uint8Array,
  constructorArgs: xdr.ScVal[],
  salt: Uint8Array
): Promise<string> {
  await uploadWasm(server, networkPassphrase, deployer, wasm);
  const wasmHash = hash(wasm);
  return createContract(server, networkPassphrase, deployer, wasmHash, constructorArgs, salt);
}

async function uploadWasm(
  server: rpc.Server,
  networkPassphrase: string,
  deployer: Keypair,
  wasm: Uint8Array
): Promise<void> {
  const account = await server.getAccount(deployer.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.uploadContractWasm({ wasm }))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new RejectedByNetworkError(`Contract upload simulation failed: ${sim.error}`);
  }

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(deployer);
  await submitAndWait(server, prepared);
}

async function createContract(
  server: rpc.Server,
  networkPassphrase: string,
  deployer: Keypair,
  wasmHash: Uint8Array,
  constructorArgs: xdr.ScVal[],
  salt: Uint8Array
): Promise<string> {
  const account = await server.getAccount(deployer.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase })
    .addOperation(
      Operation.createCustomContract({
        address: new Address(deployer.publicKey()),
        wasmHash,
        constructorArgs,
        salt,
      })
    )
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new RejectedByNetworkError(`Contract deployment simulation failed: ${sim.error}`);
  }
  if (!sim.result) {
    throw new Error('Contract deployment simulation returned no result.');
  }
  const contractId = scValToNative(sim.result.retval) as string;

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(deployer);
  await submitAndWait(server, prepared);

  return contractId;
}

/** How often to resend when the node answers TRY_AGAIN_LATER. Together with the delay this stays
 * inside the 30 second time bound the transactions here are built with. */
const SEND_ATTEMPTS = 10;

export async function submitAndWait(
  server: rpc.Server,
  tx: Parameters<rpc.Server['sendTransaction']>[0],
  retryDelayMs = 2_000
): Promise<void> {
  // TRY_AGAIN_LATER means the node did not take the transaction (a busy or catching-up node).
  // It was never queued, so polling for it could only ever report NOT_FOUND.
  let sendResult = await server.sendTransaction(tx);
  for (let i = 1; sendResult.status === 'TRY_AGAIN_LATER' && i < SEND_ATTEMPTS; i++) {
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    sendResult = await server.sendTransaction(tx);
  }
  if (sendResult.status === 'ERROR') {
    const detail = sendResult.errorResult ? sendResult.errorResult.toXDR('base64') : 'unknown error';
    throw new Error(`Transaction submission was rejected: ${detail}`);
  }
  if (sendResult.status === 'TRY_AGAIN_LATER') {
    throw new Error(
      `The node answered TRY_AGAIN_LATER ${SEND_ATTEMPTS} times to transaction ${sendResult.hash}.`
    );
  }

  const result = await server.pollTransaction(sendResult.hash, { attempts: 30 });
  if (result.status === rpc.Api.GetTransactionStatus.FAILED) {
    throw new RejectedByNetworkError(
      `Transaction ${sendResult.hash} failed on the ledger: ${JSON.stringify(result.resultXdr.result)}`
    );
  }
  if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(
      `Transaction ${sendResult.hash} did not succeed: sent=${sendResult.status}, status=${result.status}`
    );
  }
}
