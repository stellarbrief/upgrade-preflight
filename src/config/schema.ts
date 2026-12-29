import { z } from 'zod';

// Every object here is strict. An unknown key is almost always a misspelled one, and dropping it
// would silently switch off the setting it was meant to be (`expect` instead of `expected`).

export const DECIMAL_INTEGER_PATTERN = /^-?\d+$/;

type LargeIntegerType = 'u64' | 'i64' | 'u128' | 'i128';

function decimalIntegerString(type: LargeIntegerType) {
  return z.string().superRefine((value, ctx) => {
    if (!DECIMAL_INTEGER_PATTERN.test(value)) {
      ctx.addIssue({
        code: 'custom',
        message: `${type} value ${JSON.stringify(value)} must be a decimal integer`,
      });
    }
  });
}

export const ScVarArgSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('u32'), value: z.number().int().nonnegative() }),
  z.strictObject({ type: z.literal('i32'), value: z.number().int() }),
  z.strictObject({ type: z.literal('u64'), value: decimalIntegerString('u64') }),
  z.strictObject({ type: z.literal('i64'), value: decimalIntegerString('i64') }),
  z.strictObject({ type: z.literal('u128'), value: decimalIntegerString('u128') }),
  z.strictObject({ type: z.literal('i128'), value: decimalIntegerString('i128') }),
  z.strictObject({ type: z.literal('bool'), value: z.boolean() }),
  z.strictObject({ type: z.literal('string'), value: z.string() }),
  z.strictObject({ type: z.literal('symbol'), value: z.string() }),
  z.strictObject({ type: z.literal('address'), value: z.string() }),
  z.strictObject({ type: z.literal('bytes'), value: z.string() }),
  // Resolved at run time to the scenario's own `sourceAccount` public key — the config can't
  // know that address in advance, since a fresh keypair is generated and funded per run.
  z.strictObject({ type: z.literal('source-account') }),
  // Another account declared in `accounts[]`, resolved to its public key at run time.
  z.strictObject({ type: z.literal('account'), value: z.string().min(1) }),
  // A contract declared in `contracts[]`, resolved to the address it is deployed at.
  z.strictObject({ type: z.literal('contract'), value: z.string().min(1) }),
]);

export type ScVarArg = z.infer<typeof ScVarArgSchema>;

export const ThresholdsSchema = z.strictObject({
  costPercent: z.number().positive().default(5),
});

export type Thresholds = z.infer<typeof ThresholdsSchema>;

export const ContractEntrySchema = z.strictObject({
  name: z.string().min(1),
  wasm: z.string().min(1),
  /** Passed to the contract's `__constructor` when it is deployed. */
  constructorArgs: z.array(ScVarArgSchema).default([]),
});

export type ContractEntry = z.infer<typeof ContractEntrySchema>;

export const ExpectedResultSchema = z.strictObject({
  success: z.boolean().optional(),
  errorContains: z.string().optional(),
});

export type ExpectedResult = z.infer<typeof ExpectedResultSchema>;

export const ScenarioEntrySchema = z.strictObject({
  name: z.string().min(1),
  contract: z.string().min(1),
  function: z.string().min(1),
  args: z.array(ScVarArgSchema).default([]),
  sourceAccount: z.string().min(1).default('default'),
  submit: z.boolean().default(false),
  expected: ExpectedResultSchema.optional(),
  thresholds: ThresholdsSchema.partial().optional(),
});

export type ScenarioEntry = z.infer<typeof ScenarioEntrySchema>;

export const PreflightConfigSchema = z
  .strictObject({
    contracts: z.array(ContractEntrySchema).min(1),
    accounts: z.array(z.string().min(1)).default(['default']),
    scenarios: z.array(ScenarioEntrySchema).min(1),
    thresholds: ThresholdsSchema.default({ costPercent: 5 }),
  })
  .refine(
    (config) => {
      const contractNames = new Set(config.contracts.map((c) => c.name));
      return config.scenarios.every((s) => contractNames.has(s.contract));
    },
    { message: 'Every scenario.contract must reference a name declared in contracts[].' }
  )
  .refine(
    (config) => {
      const accountNames = new Set(config.accounts);
      return config.scenarios.every((s) => accountNames.has(s.sourceAccount));
    },
    { message: 'Every scenario.sourceAccount must reference a name declared in accounts[].' }
  )
  .refine(
    (config) => {
      const accountNames = new Set(config.accounts);
      const args = [
        ...config.contracts.flatMap((c) => c.constructorArgs),
        ...config.scenarios.flatMap((s) => s.args),
      ];
      return args.every((arg) => arg.type !== 'account' || accountNames.has(arg.value));
    },
    { message: 'Every argument of type "account" must name an account declared in accounts[].' }
  )
  // Contracts are deployed in the order listed, so a constructor can only be given the address of
  // one that already exists.
  .refine(
    (config) =>
      config.contracts.every((contract, index) =>
        contract.constructorArgs.every(
          (arg) =>
            arg.type !== 'contract' ||
            config.contracts.slice(0, index).some((earlier) => earlier.name === arg.value)
        )
      ),
    { message: 'A constructor argument of type "contract" must name a contract listed before it.' }
  )
  .refine(
    (config) => {
      const contractNames = new Set(config.contracts.map((c) => c.name));
      return config.scenarios.every((s) =>
        s.args.every((arg) => arg.type !== 'contract' || contractNames.has(arg.value))
      );
    },
    { message: 'Every argument of type "contract" must name a contract declared in contracts[].' }
  );

export type PreflightConfig = z.infer<typeof PreflightConfigSchema>;
