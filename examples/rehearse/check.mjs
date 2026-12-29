/* global process, console */
// Runs before and after the upgrade. It stands in for your own app: it exits 0 only if it can
// still do the two things it relies on.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BASE_FEE, Contract, TransactionBuilder, rpc, scValToNative } from '@stellar/stellar-sdk';
import { createFundedAccount } from '../../dist/sdk/accounts.js';

const {
  STELLAR_RPC_URL,
  STELLAR_FRIENDBOT_URL,
  STELLAR_NETWORK_PASSPHRASE: networkPassphrase,
  PREFLIGHT_STATE_DIR,
  PREFLIGHT_LEDGER,
} = process.env;

const server = new rpc.Server(STELLAR_RPC_URL, { allowHttp: true });
const contractId = (await readFile(join(PREFLIGHT_STATE_DIR, 'contract.txt'), 'utf8')).trim();

// 1. The contract still holds what setup wrote.
const { keypair } = await createFundedAccount(STELLAR_FRIENDBOT_URL);
const tx = new TransactionBuilder(await server.getAccount(keypair.publicKey()), {
  fee: BASE_FEE,
  networkPassphrase,
})
  .addOperation(new Contract(contractId).call('get'))
  .setTimeout(60)
  .build();
const simulation = await server.simulateTransaction(tx);
if (rpc.Api.isSimulationError(simulation)) throw new Error(simulation.error);
const count = scValToNative(simulation.result.retval);
if (count !== 2) throw new Error(`Expected the counter to hold 2, but it holds ${count}.`);
console.log('Contract data is intact: the counter holds 2.');

// 2. The app can still decode a ledger, as an indexer or event processor has to.
const page = await server.getLedgers({
  startLedger: Number(PREFLIGHT_LEDGER),
  pagination: { limit: 1 },
});
const ledger = page.ledgers[0];
if (!ledger?.headerXdr || !ledger.metadataXdr) throw new Error('RPC returned no ledger data.');
console.log(`Read and decoded ledger ${ledger.sequence}.`);
