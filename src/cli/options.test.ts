import { describe, expect, it } from 'vitest';
import { parseCommandOption } from './options.js';

describe('parseCommandOption', () => {
  it('returns the command unchanged', () => {
    expect(parseCommandOption(' npm test ')).toBe(' npm test ');
  });

  it.each(['', '  ', '\n'])('refuses the blank command %j', (value) => {
    expect(() => parseCommandOption(value)).toThrow('The command is empty.');
  });
});
