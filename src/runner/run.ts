import { readFile } from 'node:fs/promises';
import { BASE_FEE, Operation, TransactionBuilder, hash, rpc } from '@stellar/stellar-sdk';
import type { Keypair, xdr } from '@stellar/stellar-sdk';
import { allArgs, type PreflightConfig, type ScVarArg, type ScenarioEntry } from '../config/schema.js';
import type { ScenarioResult } from '../diff/types.js';
import { waitForLedgerProtocol } from '../network/protocol-check.js';
import { startQuickstart } from '../network/quickstart.js';
import { createFundedAccount, type FundedAccount } from '../sdk/accounts.js';
import { toScVal } from '../sdk/args.js';
import { signAuthorizations } from '../sdk/auth.js';
import { RejectedByNetworkError, deployContract, submitAndWait } from '../sdk/deploy.js';
import {
  buildSubstitutions,
  normalizeEventXdr,
  normalizeText,
  normalizeValue,
  type Substitution,
} from '../sdk/normalize.js';
import { simulate } from '../sdk/simulate.js';

export interface RunOptions {
  hostPort: number;
  containerName: string;
  protocolVersion: number;
  configDir: string;
  /** A keypair for each name in `accounts`. Give both protocols the same ones. */
  identities: ReadonlyMap<string, Keypair>;
  /** stellar/quickstart image reference; defaults to `stellar/quickstart:latest`. */
  image?: string;
}

/** How long a signature made for a scenario stays good. The same on both networks, because the
 * fee for recording a used signature grows with it. */
const SIGNATURE_LEDGERS = 100;

/** Runs an entire config (fund accounts, deploy contracts, execute every scenario) against one
 * protocol version on its own local quickstart network, always tearing the network down. */
export async function runAgainstProtocol(
  config: PreflightConfig,
  opts: RunOptions
): Promise<ScenarioResult[]> {
  const network = await startQuickstart({
    containerName: opts.containerName,
    hostPort: opts.hostPort,
    protocolVersion: opts.protocolVersion,
    image: opts.image,
  });

  try {
    const server = new rpc.Server(network.rpcUrl, { allowHttp: true });

    await waitForLedgerProtocol(
      async () => (await server.getNetwork()).protocolVersion,
      opts.protocolVersion
    );

    const accounts = new Map<string, FundedAccount>();
    for (const name of config.accounts) {
      const keypair = opts.identities.get(name);
      if (!keypair) throw new Error(`No keypair for account "${name}".`);
      accounts.set(name, await createFundedAccount(network.friendbotUrl, keypair));
    }

    const deployerName = config.accounts[0];
    if (!deployerName) throw new Error('config.accounts must declare at least one account.');
    const deployer = accounts.get(deployerName)!.keypair;

    const publicKeys = new Map([...accounts].map(([name, account]) => [name, account.publicKey]));

    const contracts = new Map<string, string>();
    const undeployed = new Map<string, string>();
    for (const [index, contractEntry] of config.contracts.entries()) {
      const needed = firstUndeployed(contractEntry.constructorArgs, undeployed);
      if (needed !== undefined) {
        undeployed.set(contractEntry.name, `It ${needsUndeployed(needed, undeployed)}`);
        continue;
      }
      const wasm = await readFile(resolveWasmPath(opts.configDir, contractEntry.wasm));
      const constructorArgs = contractEntry.constructorArgs.map((arg) =>
        toScVal(arg, deployer.publicKey(), publicKeys, contracts)
      );
      try {
        const contractId = await deployContract(
          server,
          network.networkPassphrase,
          deployer,
          wasm,
          constructorArgs,
          // With the same deployer on both protocols, this gives each contract the same address.
          hash(Buffer.from(`contract:${index}`))
        );
        contracts.set(contractEntry.name, contractId);
      } catch (err) {
        if (!(err instanceof RejectedByNetworkError)) throw err;
        undeployed.set(contractEntry.name, err.message);
      }
    }

    const subs = buildSubstitutions(contracts, publicKeys);

    const results: ScenarioResult[] = [];
    for (const scenario of config.scenarios) {
      const refusal = undeployed.get(scenario.contract);
      const needed = firstUndeployed(scenario.args, undeployed);
      if (refusal !== undefined || needed !== undefined) {
        const message =
          refusal !== undefined
            ? `Contract "${scenario.contract}" could not be deployed. ${refusal}`
            : `The call ${needsUndeployed(needed!, undeployed)}`;
        results.push(errorResult(scenario.name, message, 'deployment'));
        continue;
      }
      results.push(
        await runScenario(server, network.networkPassphrase, scenario, accounts, contracts, subs)
      );
    }
    return results;
  } finally {
    await network.stop();
  }
}

/** The first contract these arguments ask for that could not be deployed, if any. */
function firstUndeployed(
  args: ScVarArg[],
  undeployed: ReadonlyMap<string, string>
): string | undefined {
  for (const arg of allArgs(args)) {
    if (arg.type === 'contract' && undeployed.has(arg.value)) return arg.value;
  }
  return undefined;
}

/** Reads after "Contract X could not be deployed." or "The call", and keeps the network's reason. */
function needsUndeployed(name: string, undeployed: ReadonlyMap<string, string>): string {
  return `needs contract "${name}", which could not be deployed. ${undeployed.get(name)}`;
}

function resolveWasmPath(configDir: string, wasmPath: string): string {
  return wasmPath.startsWith('/') || /^[A-Za-z]:/.test(wasmPath)
    ? wasmPath
    : `${configDir}/${wasmPath}`;
}

async function runScenario(
  server: rpc.Server,
  networkPassphrase: string,
  scenario: ScenarioEntry,
  accounts: Map<string, FundedAccount>,
  contracts: Map<string, string>,
  subs: Substitution[]
): Promise<ScenarioResult> {
  try {
    const account = accounts.get(scenario.sourceAccount);
    if (!account) throw new Error(`No funded account named "${scenario.sourceAccount}".`);
    const contractId = contracts.get(scenario.contract);
    if (!contractId) throw new Error(`No deployed contract named "${scenario.contract}".`);

    const publicKeys = new Map([...accounts].map(([name, a]) => [name, a.publicKey]));
    const invocation = (auth?: xdr.SorobanAuthorizationEntry[]) =>
      buildInvocation(
        server,
        networkPassphrase,
        account.keypair,
        contractId,
        scenario,
        publicKeys,
        contracts,
        auth
      );

    let tx = await invocation();
    let outcome = await simulate(server, tx);

    // The first simulation says which signatures the call needs. With `signers`, sign those and
    // have the network check them.
    if (scenario.signers && outcome.success) {
      const signers = scenario.signers.map((name) => accounts.get(name)!.keypair);
      const { sequence } = await server.getLatestLedger();
      const auth = await signAuthorizations(
        outcome.auth,
        signers,
        sequence + SIGNATURE_LEDGERS,
        networkPassphrase
      );
      tx = await invocation(auth);
      outcome = await simulate(server, tx, 'enforce');
    }

    if (scenario.submit && outcome.success) {
      const prepared = await server.prepareTransaction(tx);
      prepared.sign(account.keypair);
      await submitAndWait(server, prepared);
    }

    return {
      scenario: scenario.name,
      status: 'ok',
      success: outcome.success,
      returnValue: normalizeValue(outcome.returnValue, subs),
      contractError:
        outcome.contractError === null ? null : normalizeText(outcome.contractError, subs),
      events: outcome.events.map((event) => normalizeEventXdr(event, subs)),
      resources: outcome.resources,
      minResourceFee: outcome.minResourceFee,
    };
  } catch (err) {
    const rejected = err instanceof RejectedByNetworkError ? 'transaction' : undefined;
    return errorResult(scenario.name, (err as Error).message, rejected);
  }
}

function errorResult(
  scenario: string,
  toolError: string,
  rejected?: ScenarioResult['rejected']
): ScenarioResult {
  return {
    scenario,
    status: 'error',
    toolError,
    ...(rejected ? { rejected } : {}),
    success: false,
    returnValue: null,
    contractError: null,
    events: [],
    resources: null,
    minResourceFee: null,
  };
}

async function buildInvocation(
  server: rpc.Server,
  networkPassphrase: string,
  source: Keypair,
  contractId: string,
  scenario: ScenarioEntry,
  publicKeys: ReadonlyMap<string, string>,
  contracts: ReadonlyMap<string, string>,
  auth?: xdr.SorobanAuthorizationEntry[]
) {
  const account = await server.getAccount(source.publicKey());
  const args = scenario.args.map((arg) =>
    toScVal(arg, source.publicKey(), publicKeys, contracts)
  );
  return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase })
    .addOperation(
      Operation.invokeContractFunction({
        contract: contractId,
        function: scenario.function,
        args,
        ...(auth ? { auth } : {}),
      })
    )
    .setTimeout(30)
    .build();
}
