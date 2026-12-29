/* global process, console, URL */
// Runs once, before the upgrade: deploys the counter contract and writes a value into it.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BASE_FEE, Contract, TransactionBuilder, rpc } from '@stellar/stellar-sdk';
import { createFundedAccount } from '../../dist/sdk/accounts.js';
import { deployContract, submitAndWait } from '../../dist/sdk/deploy.js';

const {
  STELLAR_RPC_URL,
  STELLAR_FRIENDBOT_URL,
  STELLAR_NETWORK_PASSPHRASE: networkPassphrase,
  PREFLIGHT_STATE_DIR,
} = process.env;

const server = new rpc.Server(STELLAR_RPC_URL, { allowHttp: true });
const { keypair } = await createFundedAccount(STELLAR_FRIENDBOT_URL);
const wasm = await readFile(new URL('../wasm/counter.wasm', import.meta.url));
const contractId = await deployContract(server, networkPassphrase, keypair, wasm);

for (let i = 0; i < 2; i++) {
  const account = await server.getAccount(keypair.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase })
    .addOperation(new Contract(contractId).call('increment'))
    .setTimeout(60)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(keypair);
  await submitAndWait(server, prepared);
}

await writeFile(join(PREFLIGHT_STATE_DIR, 'contract.txt'), contractId, 'utf8');
console.log(`Deployed ${contractId} and incremented it twice.`);
