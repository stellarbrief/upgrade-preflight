import { Address, authorizeEntry, type Keypair, type xdr } from '@stellar/stellar-sdk';

/** Signs the authorizations a simulation asked for, using only the keypairs given. An entry that
 * none of them can sign is left out, so checking the call again refuses it, as a ledger would.
 *
 * An entry for the transaction's own source account carries no signature of its own: signing the
 * transaction covers it. Only ordinary (`G...`) accounts can sign; a contract that checks its own
 * signatures is left out. */
export async function signAuthorizations(
  entries: readonly xdr.SorobanAuthorizationEntry[],
  signers: readonly Keypair[],
  validUntilLedger: number,
  networkPassphrase: string
): Promise<xdr.SorobanAuthorizationEntry[]> {
  const signed: xdr.SorobanAuthorizationEntry[] = [];
  for (const entry of entries) {
    if (entry.credentials.type === 'sorobanCredentialsSourceAccount') {
      signed.push(entry);
      continue;
    }
    const address = requiredSigner(entry.credentials);
    const keypair = signers.find((signer) => signer.publicKey() === address);
    if (keypair) {
      signed.push(await authorizeEntry(entry, keypair, validUntilLedger, networkPassphrase));
    }
  }
  return signed;
}

function requiredSigner(credentials: xdr.SorobanCredentials): string | undefined {
  if (credentials.type === 'sorobanCredentialsAddress') {
    return Address.fromScAddress(credentials.address.address).toString();
  }
  if (credentials.type === 'sorobanCredentialsAddressV2') {
    return Address.fromScAddress(credentials.addressV2.address).toString();
  }
  return undefined;
}
