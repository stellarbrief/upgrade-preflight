import { Address, Keypair, Networks, StrKey, xdr } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import { signAuthorizations } from './auth.js';

const alice = Keypair.random();
const bob = Keypair.random();

const invocation = new xdr.SorobanAuthorizedInvocation({
  function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
    new xdr.InvokeContractArgs({
      contractAddress: new Address(StrKey.encodeContract(Buffer.alloc(32, 1))).toScAddress(),
      functionName: 'restricted',
      args: [],
    })
  ),
  subInvocations: [],
});

/** An entry as a recording simulation returns it: naming who must sign, not yet signed. */
const needs = (publicKey: string) =>
  new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(
      new xdr.SorobanAddressCredentials({
        address: new Address(publicKey).toScAddress(),
        nonce: 1n,
        signatureExpirationLedger: 0,
        signature: xdr.ScVal.scvVoid(),
      })
    ),
    rootInvocation: invocation,
  });

const fromSender = new xdr.SorobanAuthorizationEntry({
  credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
  rootInvocation: invocation,
});

const sign = (entries: xdr.SorobanAuthorizationEntry[], signers: Keypair[]) =>
  signAuthorizations(entries, signers, 500, Networks.STANDALONE);

const credentialsOf = (entry: xdr.SorobanAuthorizationEntry) => {
  if (entry.credentials.type !== 'sorobanCredentialsAddressV2') throw new Error('unexpected type');
  return entry.credentials.addressV2;
};

describe('signAuthorizations', () => {
  it('signs for a listed account, until the given ledger', async () => {
    const [entry] = await sign([needs(bob.publicKey())], [bob]);

    expect(credentialsOf(entry!).signatureExpirationLedger).toBe(500);
    expect(credentialsOf(entry!).signature.type).toBe('scvVec');
  });

  it('leaves out what a listed account cannot sign', async () => {
    await expect(sign([needs(bob.publicKey())], [alice])).resolves.toEqual([]);
    await expect(sign([needs(bob.publicKey())], [])).resolves.toEqual([]);
  });

  it('signs each entry with its own account', async () => {
    const signed = await sign([needs(alice.publicKey()), needs(bob.publicKey())], [bob, alice]);

    expect(signed.map((e) => Address.fromScAddress(credentialsOf(e).address).toString())).toEqual([
      alice.publicKey(),
      bob.publicKey(),
    ]);
  });

  it('keeps the entry the transaction signature covers, even with no signers', async () => {
    await expect(sign([fromSender], [])).resolves.toEqual([fromSender]);
  });
});
