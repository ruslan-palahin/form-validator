import type { FieldCheck, Rule, ValidationError } from './types.js';

export const firstFailure = async (
  rules: readonly Rule[],
  check: FieldCheck,
): Promise<ValidationError[]> => {
  for (const fieldRule of rules) {
    const errors = await fieldRule(check);
    const hasFailed = errors.length > 0;
    if (hasFailed) {
      return [...errors];
    }
  }
  return [];
};
