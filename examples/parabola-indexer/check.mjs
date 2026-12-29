/* global process, console, URL */
// Runs Parabola's own Stellar indexer (built from its repository, not modified) against the local
// network, before and after the upgrade. Its position is kept between the two runs, so the second
// one resumes across the upgrade the way a live indexer does.
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { createServer } from 'node:https';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const {
  PARABOLA_DIR,
  TLS_CERT,
  TLS_KEY,
  STELLAR_RPC_URL,
  PREFLIGHT_LEDGER,
  PREFLIGHT_PHASE,
  PREFLIGHT_STATE_DIR,
} = process.env;

const load = (file) => import(pathToFileURL(resolve(PARABOLA_DIR, 'dist', file)).href);
const { syncStellarBurns, FileIndexerCursorStore } = await load('indexer/index.js');
const { MemoryTransferStore } = await load('execution/index.js');

// The indexer only accepts https, and the local network speaks http. This passes every request and
// response through unchanged.
const relay = createServer(
  { cert: await readFile(TLS_CERT), key: await readFile(TLS_KEY) },
  (incoming, outgoing) => {
    const upstream = request(
      new URL(STELLAR_RPC_URL),
      { method: incoming.method, headers: incoming.headers },
      (response) => {
        outgoing.writeHead(response.statusCode, response.headers);
        response.pipe(outgoing);
      }
    );
    upstream.on('error', (error) => outgoing.destroy(error));
    incoming.pipe(upstream);
  }
);
await new Promise((ready) => relay.listen(0, 'localhost', ready));

// One transfer waiting for its burn. Without it the indexer has nothing to look for and would skip
// reading events. No bridge contract exists on the local network, so it must stay unmatched.
const transfers = new MemoryTransferStore();
await transfers.create({
  idempotencyKey: 'waiting',
  phase: 'burning',
  from: 'stellar',
  to: 'arc',
  network: 'testnet',
  amount: '1',
  recipient: `0x${'11'.repeat(20)}`,
  sourceAddress: 'not-on-this-network',
  createdAt: 0,
  updatedAt: 0,
});

const cursorStore = new FileIndexerCursorStore(join(PREFLIGHT_STATE_DIR, 'cursors'));
const stream = 'burns';

try {
  const saved = await cursorStore.get(stream);
  if (Boolean(saved) !== (PREFLIGHT_PHASE === 'after')) {
    throw new Error(`Unexpected saved position in the "${PREFLIGHT_PHASE}" run.`);
  }
  const result = await syncStellarBurns(transfers, {
    network: 'testnet',
    rpcUrl: `https://localhost:${relay.address().port}${new URL(STELLAR_RPC_URL).pathname}`,
    startLedger: Number(PREFLIGHT_LEDGER) - 1,
    cursorStore,
    stream,
  });

  if (saved && result.fromLedger !== Number(saved.blockNumber) + 1) {
    throw new Error(`Saved at ledger ${saved.blockNumber} but resumed at ${result.fromLedger}.`);
  }
  if (!result.cursor || result.toLedger < Number(PREFLIGHT_LEDGER)) {
    throw new Error(`Stopped at ledger ${result.toLedger}, before ${PREFLIGHT_LEDGER}.`);
  }
  if (result.summary.unmatched.join() !== 'waiting') {
    throw new Error(`Unexpected indexer summary: ${JSON.stringify(result.summary)}`);
  }
  console.log(`Indexed ledgers ${result.fromLedger} to ${result.toLedger} and saved the position.`);
} catch (error) {
  console.error(`The indexer stopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  relay.closeAllConnections();
  relay.close();
}
