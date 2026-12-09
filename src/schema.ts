import * as errorKey from './error-key.js';
import { firstFailure } from './first-failure.js';
import type {
  JsonObject,
  Rule,
  Schema,
  ValidationError,
  ValidationResult,
} from './types.js';
import { isAbsent, isJsonObject } from './value-shape.js';

export { isJsonObject } from './value-shape.js';

const ROOT_FIELD = 'general';

const childField = (parent: string, name: string): string =>
  parent === '' ? name : `${parent}.${name}`;

const ownValueOf = (input: JsonObject, name: string): unknown =>
  Object.hasOwn(input, name) ? input[name] : undefined;

export const check = async (
  input: unknown,
  fields: Schema,
  parent = '',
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
    errors.push(...fieldErrors);
  }
  return errors;
};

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
    return check(value, fields, field);
  };

export const each =
  (fields: Schema): Rule =>
  async ({ value, field }) => {
    if (isAbsent(value)) {
      return [{ field, key: errorKey.REQUIRED }];
    }
    if (!Array.isArray(value)) {
      return [{ field, key: errorKey.ARRAY }];
    }
    const errors: ValidationError[] = [];
    for (const [index, item] of value.entries()) {
      const itemErrors = await check(item, fields, `${field}[${index}]`);
      errors.push(...itemErrors);
    }
    return errors;
  };

export const resultOf = (
  errors: readonly ValidationError[],
): ValidationResult => ({
  isValid: errors.length === 0,
  errors: [...errors],
});
