import * as errorKey from './error-key.js';
import { firstFailure } from './first-failure.js';
import type {
  Bounds,
  DistinctOptions,
  EmailOptions,
  FindById,
  FindExistingIds,
  FindOwnerId,
  Next,
  Rule,
  TextOptions,
  ValidationError,
} from './types.js';
import { isAbsent, isJsonObject, ownValueOf } from './value-shape.js';

type BoundKeys = { min: string; max: string };

type DistinctValue = string | number | boolean;

type DistinctCandidate = { field: string; value: unknown };

const INTEGER_COLUMN_MAX = 2_147_483_647;

const ID_BOUNDS: Bounds = { min: 1, max: INTEGER_COLUMN_MAX };

const UNIX_TIME_BOUNDS: Bounds = { min: 0, max: INTEGER_COLUMN_MAX };

const EMAIL_LENGTH_BOUNDS: Bounds = { max: 254 };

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

const characterCountOf = (value: string): number => Array.from(value).length;

const isBlank = (value: string): boolean => value.trim() === '';

const isUnfilled = (value: unknown): boolean =>
  isAbsent(value) || (typeof value === 'string' && isBlank(value));

const copyWithoutGlobalFlag = (pattern: RegExp): RegExp =>
  new RegExp(pattern.source, pattern.flags.replaceAll('g', ''));

const errorWithKey = (
  error: ValidationError,
  key: string,
): ValidationError => {
  if (error.params === undefined) {
    return { field: error.field, key };
  }
  return { field: error.field, key, params: error.params };
};

const isDistinctValue = (item: unknown): item is DistinctValue => {
  if (typeof item === 'number') {
    return !Number.isNaN(item);
  }
  return typeof item === 'string' || typeof item === 'boolean';
};

const comparedValueOf = (
  item: DistinctValue,
  options: DistinctOptions,
): DistinctValue => {
  if (typeof item === 'string' && options.ignoreCase === true) {
    return item.toLowerCase();
  }
  return item;
};

const duplicateErrorsOf = (
  candidates: readonly DistinctCandidate[],
  options: DistinctOptions,
): ValidationError[] => {
  const seenValues = new Set<DistinctValue>();
  const errors: ValidationError[] = [];
  for (const candidate of candidates) {
    if (isDistinctValue(candidate.value)) {
      const comparedValue = comparedValueOf(candidate.value, options);
      if (seenValues.has(comparedValue)) {
        errors.push({ field: candidate.field, key: errorKey.DUPLICATE });
      }
      seenValues.add(comparedValue);
    }
  }
  return errors;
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
    check.value === undefined ? [] : firstFailure(rules, check);

export const nullable =
  (...rules: Rule[]): Rule =>
  (check) =>
    check.value === null ? [] : firstFailure(rules, check);

export const nullish =
  (...rules: Rule[]): Rule =>
  (check) =>
    isAbsent(check.value) ? [] : firstFailure(rules, check);

export const ifFilled =
  (...rules: Rule[]): Rule =>
  (check) =>
    isUnfilled(check.value) ? [] : firstFailure(rules, check);

export const text = (
  options: TextOptions = {},
  next?: Next<string>,
): Rule => {
  if (typeof options === 'function') {
    throw new TypeError(
      'rule.text takes options first: write rule.text({}, next) instead of rule.text(next)',
    );
  }
  return ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (typeof value !== 'string') {
      return errorsOf(field, errorKey.TEXT);
    }
    if (isBlank(value)) {
      return options.allowEmpty === true
        ? []
        : errorsOf(field, errorKey.REQUIRED);
    }
    return nextOrPass(value, field, next);
  };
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
    return boundErrorsOf(
      characterCountOf(value),
      field,
      bounds,
      LENGTH_BOUND_KEYS,
    );
  };

export const matches = (pattern: RegExp, key: string): Rule => {
  const ownPattern = copyWithoutGlobalFlag(pattern);
  return ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (typeof value !== 'string') {
      return errorsOf(field, errorKey.TEXT);
    }
    ownPattern.lastIndex = 0;
    const isMatching = ownPattern.test(value);
    return isMatching ? [] : errorsOf(field, key);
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
    const lengthErrors = boundErrorsOf(
      characterCountOf(value),
      field,
      EMAIL_LENGTH_BOUNDS,
      LENGTH_BOUND_KEYS,
    );
    if (lengthErrors.length > 0) {
      return lengthErrors;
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
    if (!Number.isSafeInteger(value)) {
      return errorsOf(field, errorKey.INTEGER);
    }
    return nextOrPass(value, field, next);
  };

export const number =
  (bounds: Bounds = {}): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return errorsOf(field, errorKey.NUMBER);
    }
    return boundErrorsOf(value, field, bounds, NUMBER_BOUND_KEYS);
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
  (values: readonly (string | number)[]): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    const isAllowedValue = values.some(
      (allowedValue) => allowedValue === value,
    );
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
    const isNotFound = isAbsent(record) || record === false;
    return isNotFound ? errorsOf(field, notFoundKey) : [];
  });

export const existingIds = (
  find: FindExistingIds,
  notFoundKey: string,
): Rule => {
  const idRule = id();
  return async ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (!Array.isArray(value)) {
      return errorsOf(field, errorKey.ARRAY);
    }
    if (value.length === 0) {
      return [];
    }
    const idErrors: ValidationError[] = [];
    const recordIds: number[] = [];
    for (const [index, item] of value.entries()) {
      const itemCheck = { value: item, field: `${field}[${index}]` };
      const itemErrors = await idRule(itemCheck);
      for (const error of itemErrors) {
        idErrors.push(error);
      }
      if (typeof item === 'number') {
        recordIds.push(item);
      }
    }
    if (idErrors.length > 0) {
      return idErrors;
    }
    const foundIds = new Set(await find([...new Set(recordIds)]));
    const notFoundErrors: ValidationError[] = [];
    for (const [index, item] of value.entries()) {
      const isFound = foundIds.has(item);
      if (!isFound) {
        notFoundErrors.push({ field: `${field}[${index}]`, key: notFoundKey });
      }
    }
    return notFoundErrors;
  };
};

export const unique = (
  findOwnerId: FindOwnerId,
  takenKey: string,
  ownId: string | number | null,
): Rule =>
  text({}, async (value, field) => {
    const ownerId = await findOwnerId(value);
    const isFree = isAbsent(ownerId);
    const isOwnRecord = ownerId === ownId;
    const isAllowed = isFree || isOwnRecord;
    return isAllowed ? [] : errorsOf(field, takenKey);
  });

export const distinct =
  (options: DistinctOptions = {}): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (!Array.isArray(value)) {
      return errorsOf(field, errorKey.ARRAY);
    }
    const candidates: DistinctCandidate[] = [];
    for (const [index, item] of value.entries()) {
      candidates.push({ field: `${field}[${index}]`, value: item });
    }
    return duplicateErrorsOf(candidates, options);
  };

export const distinctBy =
  (property: string, options: DistinctOptions = {}): Rule =>
  ({ value, field }) => {
    if (isAbsent(value)) {
      return errorsOf(field, errorKey.REQUIRED);
    }
    if (!Array.isArray(value)) {
      return errorsOf(field, errorKey.ARRAY);
    }
    const candidates: DistinctCandidate[] = [];
    for (const [index, item] of value.entries()) {
      if (isJsonObject(item)) {
        candidates.push({
          field: `${field}[${index}].${property}`,
          value: ownValueOf(item, property),
        });
      }
    }
    return duplicateErrorsOf(candidates, options);
  };

export const withKey =
  (key: string, ...rules: Rule[]): Rule =>
  async (check) => {
    const errors = await firstFailure(rules, check);
    return errors.map((error) => errorWithKey(error, key));
  };
