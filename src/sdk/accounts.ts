import { Keypair } from '@stellar/stellar-sdk';

export interface FundedAccount {
  keypair: Keypair;
  publicKey: string;
}

/** A fresh keypair for each named account. `run` makes these once and gives the same ones to both
 * networks, so an address sorts the same way on each. They are never written anywhere. */
export function createIdentities(names: readonly string[]): Map<string, Keypair> {
  return new Map(names.map((name) => [name, Keypair.random()]));
}

/** Funds the keypair on one network through that network's friendbot. */
export async function createFundedAccount(
  friendbotUrl: string,
  keypair: Keypair
): Promise<FundedAccount> {
  const response = await fetch(`${friendbotUrl}?addr=${encodeURIComponent(keypair.publicKey())}`);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Friendbot funding failed for ${keypair.publicKey()}: ${response.status} ${body}`);
  }
  return { keypair, publicKey: keypair.publicKey() };
}
