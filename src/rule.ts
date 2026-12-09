import * as errorKey from './error-key.js';
import { firstFailure } from './first-failure.js';
import type {
  Bounds,
  EmailOptions,
  FindById,
  Next,
  Rule,
  ValidationError,
} from './types.js';
import { isAbsent } from './value-shape.js';

type BoundKeys = { min: string; max: string };

const INTEGER_COLUMN_MAX = 2_147_483_647;

const ID_BOUNDS: Bounds = { min: 1, max: INTEGER_COLUMN_MAX };

const UNIX_TIME_BOUNDS: Bounds = { min: 0, max: INTEGER_COLUMN_MAX };

const NUMBER_BOUND_KEYS: BoundKeys = {
  min: errorKey.MIN,
  max: errorKey.MAX,
};

const LENGTH_BOUND_KEYS: BoundKeys = {
  min: errorKey.LENGTH_MIN,
  max: errorKey.LENGTH_MAX,
};

const ARRAY_BOUND_KEYS: BoundKeys = {
  min: errorKey.ARRAY_LENGTH_MIN,
  max: errorKey.ARRAY_LENGTH_MAX,
};

const WHOLE_NUMBER_TEXT = /^-?\d+$/;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

const errorsOf = (field: string, key: string): ValidationError[] => [
  { field, key },
];

const boundErrorsOf = (
  size: number,
  field: string,
  bounds: Bounds,
  keys: BoundKeys,
): ValidationError[] => {
  if (bounds.min !== undefined && size < bounds.min) {
    return [{ field, key: keys.min, params: { min: bounds.min } }];
  }
  if (bounds.max !== undefined && size > bounds.max) {
    return [{ field, key: keys.max, params: { max: bounds.max } }];
  }
  return [];
};

const nextOrPass = <Value>(
  value: Value,
  field: string,
  next: Next<Value> | undefined,
): ValidationError[] | Promise<ValidationError[]> => {
  if (next === undefined) {
    return [];
  }
  return next(value, field);
};

const statelessCopyOf = (pattern: RegExp): RegExp => {
  const flagsWithoutState = pattern.flags
    .replaceAll('g', '')
    .replaceAll('y', '');
  return new RegExp(pattern.source, flagsWithoutState);
};

export const required =
  (): Rule =>
  ({ value, field }) =>
    isAbsent(value) ? errorsOf(field, errorKey.REQUIRED) : [];

export const absent =
  (): Rule =>
  ({ value, field }) =>
    isAbsent(value) ? [] : errorsOf(field, errorKey.NOT_ALLOWED);

export const optional =
  (...rules: Rule[]): Rule =>
  (check) =>
    isAbsent(check.value) ? [] : firstFailure(rules, check);

export const nullable =
  (...rules: Rule[]): Rule =>
  (check) =>
    check.value === null ? [] : firstFailure(rules, check);

export const text =
  (next?: Next<string>): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (typeof value !== 'string') {
      return errorsOf(field, errorKey.TEXT);
    }
    if (value === '') {
      return errorsOf(field, errorKey.REQUIRED);
    }
    return nextOrPass(value, field, next);
  };

export const length =
  (bounds: Bounds): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (typeof value !== 'string') {
      return errorsOf(field, errorKey.TEXT);
    }
    return boundErrorsOf(value.length, field, bounds, LENGTH_BOUND_KEYS);
  };

export const matches = (pattern: RegExp, key: string): Rule => {
  const ownPattern = statelessCopyOf(pattern);
  return ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (typeof value !== 'string') {
      return errorsOf(field, errorKey.TEXT);
    }
    return ownPattern.test(value) ? [] : errorsOf(field, key);
  };
};

export const email =
  (options: EmailOptions = {}): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (typeof value !== 'string') {
      return errorsOf(field, errorKey.TEXT);
    }
    if (value === '') {
      return options.allowEmpty === true
        ? []
        : errorsOf(field, errorKey.REQUIRED);
    }
    return EMAIL_PATTERN.test(value) ? [] : errorsOf(field, errorKey.EMAIL);
  };

export const integer =
  (bounds: Bounds = {}, next?: Next<number>): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      return errorsOf(field, errorKey.INTEGER);
    }
    const boundErrors = boundErrorsOf(value, field, bounds, NUMBER_BOUND_KEYS);
    if (boundErrors.length > 0) {
      return boundErrors;
    }
    return nextOrPass(value, field, next);
  };

export const number =
  (): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    const isFiniteNumber = typeof value === 'number' && Number.isFinite(value);
    return isFiniteNumber ? [] : errorsOf(field, errorKey.NUMBER);
  };

export const boolean =
  (): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    const isBoolean = typeof value === 'boolean';
    return isBoolean ? [] : errorsOf(field, errorKey.BOOLEAN);
  };

export const oneOf =
  (values: readonly string[]): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    const isAllowedValue = typeof value === 'string' && values.includes(value);
    if (isAllowedValue) {
      return [];
    }
    return [
      { field, key: errorKey.ONE_OF, params: { values: values.join(', ') } },
    ];
  };

export const id = (next?: Next<number>): Rule => integer(ID_BOUNDS, next);

export const unixTime = (next?: Next<number>): Rule =>
  integer(UNIX_TIME_BOUNDS, next);

export const idText = (next?: Next<number>): Rule => {
  const idRule = id(next);
  return ({ value, field }) => {
    if (isAbsent(value) || value === '') {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (typeof value !== 'string' || !WHOLE_NUMBER_TEXT.test(value)) {
      return errorsOf(field, errorKey.INTEGER);
    }
    return idRule({ value: Number(value), field });
  };
};

export const array =
  (bounds: Bounds = {}): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (!Array.isArray(value)) {
      return errorsOf(field, errorKey.ARRAY);
    }
    return boundErrorsOf(value.length, field, bounds, ARRAY_BOUND_KEYS);
  };

export const existingId = (find: FindById, notFoundKey: string): Rule =>
  id(async (recordId, field) => {
    const record = await find(recordId);
    return isAbsent(record) ? errorsOf(field, notFoundKey) : [];
  });
