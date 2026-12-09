import * as errorKey from './error-key.js';
import { firstFailure } from './first-failure.js';
import type {
  Rule,
  Schema,
  ValidationError,
  ValidationResult,
} from './types.js';
import { isAbsent, isJsonObject, ownValueOf } from './value-shape.js';

export { isJsonObject } from './value-shape.js';

const ROOT_FIELD = 'general';

const childField = (parent: string, name: string): string =>
  parent === '' ? name : `${parent}.${name}`;

const checkObjectAt = async (
  input: unknown,
  fields: Schema,
  parent: string,
): Promise<ValidationError[]> => {
  if (!isJsonObject(input)) {
    const field = parent === '' ? ROOT_FIELD : parent;
    return [{ field, key: errorKey.OBJECT }];
  }
  const errors: ValidationError[] = [];
  for (const [name, rules] of Object.entries(fields)) {
    const fieldCheck = {
      value: ownValueOf(input, name),
      field: childField(parent, name),
    };
    const fieldErrors = await firstFailure(rules, fieldCheck);
    for (const error of fieldErrors) {
      errors.push(error);
    }
  }
  return errors;
};

export const check = (
  input: unknown,
  fields: Schema,
): Promise<ValidationError[]> => checkObjectAt(input, fields, '');

export const checkField = (
  value: unknown,
  field: string,
  rules: readonly Rule[],
): Promise<ValidationError[]> => firstFailure(rules, { value, field });

export const object =
  (fields: Schema): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return [{ field, key: errorKey.REQUIRED }];
    }
    return checkObjectAt(value, fields, field);
  };

export const each =
  (...rules: Rule[]): Rule =>
  async ({ value, field }) => {
    if (isAbsent(value)) {
      return [{ field, key: errorKey.REQUIRED }];
    }
    if (!Array.isArray(value)) {
      return [{ field, key: errorKey.ARRAY }];
    }
    const errors: ValidationError[] = [];
    for (const [index, item] of value.entries()) {
      const itemCheck = { value: item, field: `${field}[${index}]` };
      const itemErrors = await firstFailure(rules, itemCheck);
      for (const error of itemErrors) {
        errors.push(error);
      }
    }
    return errors;
  };

export const resultOf = (
  errors: readonly ValidationError[],
): ValidationResult => ({
  isValid: errors.length === 0,
  errors: [...errors],
});
