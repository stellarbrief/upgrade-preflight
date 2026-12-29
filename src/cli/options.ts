import { InvalidArgumentError } from 'commander';

/** A blank command exits 0 in every shell, so a check that is an unset variable would "pass". */
export function parseCommandOption(value: string): string {
  if (value.trim() === '') throw new InvalidArgumentError('The command is empty.');
  return value;
}

export function parseIntOption(value: string): number {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) throw new Error(`Not a valid integer: "${value}"`);
  return parsed;
}
