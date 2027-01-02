import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig, parseConfig } from './loader.js';

const validConfig = {
  contracts: [{ name: 'hello', wasm: './hello.wasm' }],
  accounts: ['default'],
  scenarios: [
    {
      name: 'say-hello',
      contract: 'hello',
      function: 'hello',
      args: [{ type: 'symbol', value: 'world' }],
    },
  ],
};

const largeIntegerTypes = ['u64', 'i64', 'u128', 'i128'] as const;
const invalidDecimalIntegers = ['', '  ', '0x10', '0b11', '1.5', 'abc'] as const;

function configWithArg(type: (typeof largeIntegerTypes)[number], value: string) {
  return {
    ...validConfig,
    scenarios: [
      {
        ...validConfig.scenarios[0],
        args: [{ type, value }],
      },
    ],
  };
}

describe('parseConfig', () => {
  it('accepts a minimal valid config and fills in defaults', () => {
    const config = parseConfig(validConfig);
    expect(config.thresholds.costPercent).toBe(5);
    expect(config.scenarios[0]?.sourceAccount).toBe('default');
    expect(config.scenarios[0]?.submit).toBe(false);
  });

  it('rejects a scenario referencing an undeclared contract', () => {
    const bad = {
      ...validConfig,
      scenarios: [{ ...validConfig.scenarios[0], contract: 'nonexistent' }],
    };
    expect(() => parseConfig(bad)).toThrow(ConfigError);
  });

  it('rejects a scenario referencing an undeclared account', () => {
    const bad = {
      ...validConfig,
      scenarios: [{ ...validConfig.scenarios[0], sourceAccount: 'nonexistent' }],
    };
    expect(() => parseConfig(bad)).toThrow(ConfigError);
  });

  it('rejects a config with no contracts', () => {
    expect(() => parseConfig({ ...validConfig, contracts: [] })).toThrow(ConfigError);
  });

  it('rejects a config with no scenarios', () => {
    expect(() => parseConfig({ ...validConfig, scenarios: [] })).toThrow(ConfigError);
  });

  it('rejects an arg with an unknown type', () => {
    const bad = {
      ...validConfig,
      scenarios: [
        {
          ...validConfig.scenarios[0],
          args: [{ type: 'not-a-real-type', value: '1' }],
        },
      ],
    };
    expect(() => parseConfig(bad)).toThrow(ConfigError);
  });

  it.each(
    largeIntegerTypes.flatMap((type) => invalidDecimalIntegers.map((value) => [type, value] as const)),
  )('rejects non-decimal %s value %j with a path-aware error', (type, value) => {
    try {
      parseConfig(configWithArg(type, value));
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      expect((err as Error).message).toContain('scenarios.0.args.0.value');
      expect((err as Error).message).toContain(type);
      expect((err as Error).message).toContain(JSON.stringify(value));
    }
  });

  it.each([
    ['u64', '0'],
    ['u64', '18446744073709551615'],
    ['i64', '-1'],
    ['i64', '-9223372036854775808'],
    ['i64', '9223372036854775807'],
    ['u128', '0'],
    ['u128', '340282366920938463463374607431768211455'],
    ['i128', '-1'],
    ['i128', '-170141183460469231731687303715884105728'],
    ['i128', '170141183460469231731687303715884105727'],
  ] as const)('accepts decimal %s value %s', (type, value) => {
    const config = parseConfig(configWithArg(type, value));
    expect(config.scenarios[0]?.args[0]).toEqual({ type, value });
  });

  it('accepts a per-scenario threshold override', () => {
    const config = parseConfig({
      ...validConfig,
      scenarios: [{ ...validConfig.scenarios[0], thresholds: { costPercent: 10 } }],
    });
    expect(config.scenarios[0]?.thresholds?.costPercent).toBe(10);
  });

  it('error message lists the offending path', () => {
    try {
      parseConfig({ ...validConfig, contracts: [] });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      expect((err as Error).message).toContain('contracts');
    }
  });
});

describe('misspelled settings', () => {
  const scenario = validConfig.scenarios[0]!;
  const contract = validConfig.contracts[0]!;

  it.each([
    ['at the top level', { ...validConfig, threshold: { costPercent: 1 } }, '(root)', 'threshold'],
    [
      'in a contract',
      { ...validConfig, contracts: [{ ...contract, constructorArg: [] }] },
      'contracts.0',
      'constructorArg',
    ],
    [
      'in a scenario',
      { ...validConfig, scenarios: [{ ...scenario, expect: { success: true } }] },
      'scenarios.0',
      'expect',
    ],
    [
      'in expected',
      { ...validConfig, scenarios: [{ ...scenario, expected: { sucess: true } }] },
      'scenarios.0.expected',
      'sucess',
    ],
    [
      'in thresholds',
      { ...validConfig, scenarios: [{ ...scenario, thresholds: { costPercentage: 1 } }] },
      'scenarios.0.thresholds',
      'costPercentage',
    ],
    [
      'in an argument',
      { ...validConfig, scenarios: [{ ...scenario, args: [{ type: 'u32', value: 1, val: 2 }] }] },
      'scenarios.0.args.0',
      'val',
    ],
  ])('are rejected %s, naming the key and where it is', (_where, config, path, key) => {
    expect(() => parseConfig(config)).toThrow(ConfigError);
    expect(() => parseConfig(config)).toThrow(`- ${path}: Unrecognized key: "${key}"`);
  });

  it('does not reject the config of the repository itself', async () => {
    await expect(loadConfig('preflight.config.yml')).resolves.toBeDefined();
  });
});

describe('constructor arguments and account arguments', () => {
  const base = {
    accounts: ['default', 'bob'],
    contracts: [{ name: 'token', wasm: './token.wasm' }],
    scenarios: [{ name: 's', contract: 'token', function: 'mint' }],
  };

  it('accepts both, and defaults constructorArgs to none', () => {
    expect(parseConfig(base).contracts[0]!.constructorArgs).toEqual([]);
    const config = parseConfig({
      ...base,
      contracts: [
        { name: 'token', wasm: './token.wasm', constructorArgs: [{ type: 'account', value: 'bob' }] },
      ],
      scenarios: [{ ...base.scenarios[0], args: [{ type: 'account', value: 'bob' }] }],
    });
    expect(config.contracts[0]!.constructorArgs).toHaveLength(1);
  });

  it.each([
    ['a scenario', { scenarios: [{ ...base.scenarios[0], args: [{ type: 'account', value: 'eve' }] }] }],
    [
      'a constructor',
      { contracts: [{ name: 'token', wasm: './t.wasm', constructorArgs: [{ type: 'account', value: 'eve' }] }] },
    ],
  ])('rejects an undeclared account in %s', (_where, override) => {
    expect(() => parseConfig({ ...base, ...override })).toThrow(/must name an account declared/);
  });
});

describe('contract arguments', () => {
  const contract = (name: string, needs?: string) => ({
    name,
    wasm: `./${name}.wasm`,
    ...(needs ? { constructorArgs: [{ type: 'contract', value: needs }] } : {}),
  });
  const scenario = (name: string) => ({
    name: 's',
    contract: 'token',
    function: 'balance',
    args: [{ type: 'contract', value: name }],
  });

  it('accepts a constructor naming an earlier contract, and a scenario naming any contract', () => {
    const config = parseConfig({
      contracts: [contract('token'), contract('pool', 'token')],
      scenarios: [scenario('pool')],
    });
    expect(config.contracts[1]!.constructorArgs).toHaveLength(1);
  });

  it.each([
    ['one listed later', [contract('pool', 'token'), contract('token')]],
    ['itself', [contract('token', 'token')]],
    ['one that is not declared', [contract('token'), contract('pool', 'vault')]],
  ])('rejects a constructor naming %s', (_what, contracts) => {
    expect(() => parseConfig({ contracts, scenarios: [scenario('token')] })).toThrow(
      /must name a contract listed before it/
    );
  });

  it('rejects a scenario naming a contract that is not declared', () => {
    expect(() => parseConfig({ contracts: [contract('token')], scenarios: [scenario('vault')] })).toThrow(
      /must name a contract declared/
    );
  });
});

describe('signers', () => {
  const withSigners = (signers: unknown) => ({
    contracts: [{ name: 'auth', wasm: './auth.wasm' }],
    accounts: ['default', 'bob'],
    scenarios: [{ name: 's', contract: 'auth', function: 'restricted', signers }],
  });

  it('accepts declared accounts, or none at all', () => {
    expect(parseConfig(withSigners(['bob'])).scenarios[0]!.signers).toEqual(['bob']);
    expect(parseConfig(withSigners([])).scenarios[0]!.signers).toEqual([]);
  });

  it('rejects an account that is not declared', () => {
    expect(() => parseConfig(withSigners(['eve']))).toThrow(/signers must be declared/);
  });
});

describe('lists, maps and structs', () => {
  const withArg = (arg: unknown) => ({
    contracts: [{ name: 'token', wasm: './token.wasm' }],
    scenarios: [{ name: 's', contract: 'token', function: 'f', args: [arg] }],
  });
  const nested = (inner: unknown) => ({
    type: 'vec',
    value: [{ type: 'struct', value: { field: { type: 'map', value: [{ key: inner, value: { type: 'void' } }] } } }],
  });

  it('accepts them inside one another', () => {
    const config = parseConfig(withArg(nested({ type: 'u32', value: 1 })));
    expect(config.scenarios[0]!.args[0]!.type).toBe('vec');
  });

  it.each([
    ['an undeclared account', { type: 'account', value: 'eve' }, /must name an account declared/],
    ['an undeclared contract', { type: 'contract', value: 'pool' }, /must name a contract declared/],
    ['a misspelled key', { type: 'u32', vale: 1 }, /Invalid preflight config/],
  ])('checks %s however deep it is', (_what, inner, message) => {
    expect(() => parseConfig(withArg(nested(inner)))).toThrow(message);
  });

  it('rejects the same map key twice', () => {
    const entry = { key: { type: 'u32', value: 1 }, value: { type: 'u32', value: 2 } };
    expect(() => parseConfig(withArg({ type: 'map', value: [entry, entry] }))).toThrow(/same key twice/);
  });

  it('rejects a struct field name the network could not hold', () => {
    const value = { 'not a symbol': { type: 'u32', value: 1 } };
    expect(() => parseConfig(withArg({ type: 'struct', value }))).toThrow(/A struct field name is 1 to 32 letters/);
  });
});

describe('the bundled third-party token example', () => {
  it('is a valid config', async () => {
    const config = await loadConfig('examples/openzeppelin-token/preflight.config.yml');
    expect(config.contracts[0]!.constructorArgs).toHaveLength(4);
    expect(config.scenarios.every((s) => s.expected)).toBe(true);
  });
});

describe('bytes arguments', () => {
  const withArg = (arg: unknown) => ({
    ...validConfig,
    scenarios: [{ ...validConfig.scenarios[0], args: [arg] }],
  });

  it.each(['', 'deadbeef', 'DEADBEEF', '00'])('accepts %j', (value) => {
    expect(() => parseConfig(withArg({ type: 'bytes', value }))).not.toThrow();
  });

  // Each of these used to be cut short or emptied on the way to the contract, with no error.
  it.each(['zz', 'abc', 'deadbeefzz', '0xdeadbeef', 'de ad', 'deadbeef\n'])('rejects %j and shows it', (value) => {
    const parse = () => parseConfig(withArg({ type: 'bytes', value }));
    expect(parse).toThrow(ConfigError);
    expect(parse).toThrow(`bytes value ${JSON.stringify(value)} must be hex`);
  });

  it('rejects bad hex inside a list too', () => {
    const arg = { type: 'vec', value: [{ type: 'bytes', value: 'abc' }] };
    expect(() => parseConfig(withArg(arg))).toThrow('bytes value "abc" must be hex');
  });
});
