import { nativeToScVal, scvSortedMap, xdr } from '@stellar/stellar-sdk';
import { DECIMAL_INTEGER_PATTERN, type ScVarArg } from '../config/schema.js';

/** Converts our config's typed arg entries into real `xdr.ScVal`s via the SDK's own
 * `nativeToScVal` helper, rather than hand-building ScVal XDR ourselves. `bytes` values are
 * given as hex strings in config (documented in docs/WRITING_SCENARIOS.md). `sourceAccountPublicKey`
 * resolves the `source-account` sentinel arg, `accountPublicKeys` the `account` args and
 * `contractIds` the `contract` args — see schema.ts. */
export function toScVal(
  arg: ScVarArg,
  sourceAccountPublicKey: string,
  accountPublicKeys: ReadonlyMap<string, string> = new Map(),
  contractIds: ReadonlyMap<string, string> = new Map()
): xdr.ScVal {
  const encode = (inner: ScVarArg) =>
    toScVal(inner, sourceAccountPublicKey, accountPublicKeys, contractIds);

  switch (arg.type) {
    case 'account': {
      const publicKey = accountPublicKeys.get(arg.value);
      if (!publicKey) throw new Error(`No funded account named "${arg.value}".`);
      return nativeToScVal(publicKey, { type: 'address' });
    }
    case 'contract': {
      const contractId = contractIds.get(arg.value);
      if (!contractId) throw new Error(`No deployed contract named "${arg.value}".`);
      return nativeToScVal(contractId, { type: 'address' });
    }
    case 'source-account':
      return nativeToScVal(sourceAccountPublicKey, { type: 'address' });
    case 'u32':
      return nativeToScVal(arg.value, { type: 'u32' });
    case 'i32':
      return nativeToScVal(arg.value, { type: 'i32' });
    case 'u64':
      return nativeToScVal(parseDecimalInteger(arg.type, arg.value), { type: 'u64' });
    case 'i64':
      return nativeToScVal(parseDecimalInteger(arg.type, arg.value), { type: 'i64' });
    case 'u128':
      return nativeToScVal(parseDecimalInteger(arg.type, arg.value), { type: 'u128' });
    case 'i128':
      return nativeToScVal(parseDecimalInteger(arg.type, arg.value), { type: 'i128' });
    case 'bool':
      return nativeToScVal(arg.value, { type: 'bool' });
    case 'string':
      return nativeToScVal(arg.value, { type: 'string' });
    case 'symbol':
      return nativeToScVal(arg.value, { type: 'symbol' });
    case 'address':
      return nativeToScVal(arg.value, { type: 'address' });
    case 'bytes':
      return nativeToScVal(Buffer.from(arg.value, 'hex'), { type: 'bytes' });
    case 'void':
      return xdr.ScVal.scvVoid();
    case 'vec':
      return xdr.ScVal.scvVec(arg.value.map(encode));
    // The network refuses a map whose keys are out of order, so both kinds are sorted here.
    case 'map':
      return scvSortedMap(
        arg.value.map(
          (entry) => new xdr.ScMapEntry({ key: encode(entry.key), val: encode(entry.value) })
        )
      );
    case 'struct':
      return scvSortedMap(
        Object.entries(arg.value).map(
          ([field, value]) =>
            new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(field), val: encode(value) })
        )
      );
  }
}

function parseDecimalInteger(type: 'u64' | 'i64' | 'u128' | 'i128', value: string): bigint {
  if (!DECIMAL_INTEGER_PATTERN.test(value)) {
    throw new TypeError(`Invalid ${type} value ${JSON.stringify(value)}: expected a decimal integer.`);
  }
  return BigInt(value);
}
