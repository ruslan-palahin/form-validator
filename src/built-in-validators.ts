import type {
  BuiltInRuleName,
  FieldError,
  Validator,
} from './types.js';
import {
  type BoundKeys,
  NUMBER_BOUND_KEYS,
  boundErrorOf,
  idErrorOf,
  isEmpty,
  isInteger,
  isNonArrayObject,
  numberParamOf,
  ownValueOf,
} from './value-checks.js';

const LENGTH_BOUND_KEYS: BoundKeys = { min: 'length.min', max: 'length.max' };

const ARRAY_LENGTH_BOUND_KEYS: BoundKeys = {
  min: 'arrayLength.min',
  max: 'arrayLength.max',
};

const EMAIL_MAX_LENGTH = 254;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

const characterCountOf = (text: string): number => Array.from(text).length;

const isComparable = (value: unknown): boolean => {
  if (isEmpty(value)) {
    return false;
  }
  const valueType = typeof value;
  return (
    valueType === 'string' || valueType === 'number' || valueType === 'boolean'
  );
};

const comparedValueOf = (
  item: unknown,
  property: string | undefined,
): unknown => {
  if (property === undefined) {
    return item;
  }
  if (!isNonArrayObject(item)) {
    return undefined;
  }
  return ownValueOf(item, property);
};

const duplicateFieldOf = (
  fieldName: string,
  index: number,
  property: string | undefined,
): string => {
  if (property === undefined) {
    return `${fieldName}[${index}]`;
  }
  return `${fieldName}[${index}].${property}`;
};

const checkRequired: Validator = ({ value }) => {
  if (isEmpty(value)) {
    return 'required';
  }
  return undefined;
};

const checkAbsent: Validator = ({ value }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  return 'notAllowed';
};

const checkText: Validator = ({ value }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  if (typeof value !== 'string') {
    return 'text';
  }
  return undefined;
};

const checkLength: Validator = ({ value, params }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  if (typeof value !== 'string') {
    return 'text';
  }
  return boundErrorOf(
    characterCountOf(value),
    numberParamOf(params[0]),
    numberParamOf(params[1]),
    LENGTH_BOUND_KEYS,
  );
};

const checkEmail: Validator = ({ value }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  if (typeof value !== 'string') {
    return 'email';
  }
  const isTooLong = characterCountOf(value) > EMAIL_MAX_LENGTH;
  if (isTooLong || !EMAIL_PATTERN.test(value)) {
    return 'email';
  }
  return undefined;
};

const checkMatches: Validator = ({ value, params, fieldName }) => {
  const pattern = params[0];
  if (typeof pattern !== 'string') {
    throw new Error(
      `Rule "matches" in field "${fieldName}" expects a pattern string`,
    );
  }
  if (isEmpty(value)) {
    return undefined;
  }
  if (typeof value !== 'string') {
    return 'matches';
  }
  const flags = params[1];
  const regularExpression = new RegExp(
    pattern,
    typeof flags === 'string' ? flags : undefined,
  );
  if (!regularExpression.test(value)) {
    return 'matches';
  }
  return undefined;
};

const checkInteger: Validator = ({ value, params }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  if (!isInteger(value)) {
    return 'integer';
  }
  return boundErrorOf(
    value,
    numberParamOf(params[0]),
    numberParamOf(params[1]),
    NUMBER_BOUND_KEYS,
  );
};

const checkId: Validator = ({ value }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  return idErrorOf(value);
};

const checkNumber: Validator = ({ value, params }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'number';
  }
  return boundErrorOf(
    value,
    numberParamOf(params[0]),
    numberParamOf(params[1]),
    NUMBER_BOUND_KEYS,
  );
};

const checkNumeric: Validator = ({ value }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  const isNumber = typeof value === 'number' && !Number.isNaN(value);
  const isNumericText =
    typeof value === 'string' && String(parseFloat(value)) === value;
  if (isNumber || isNumericText) {
    return undefined;
  }
  return 'isNumeric';
};

const checkBoolean: Validator = ({ value }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  if (typeof value !== 'boolean') {
    return 'boolean';
  }
  return undefined;
};

const checkOneOf: Validator = ({ value, params }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  const isAllowedValue = params.some((allowedValue) => allowedValue === value);
  if (isAllowedValue) {
    return undefined;
  }
  return { key: 'oneOf', params: { values: params.join(', ') } };
};

const checkArrayLength: Validator = ({ value, params }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    return 'array';
  }
  return boundErrorOf(
    value.length,
    numberParamOf(params[0]),
    numberParamOf(params[1]),
    ARRAY_LENGTH_BOUND_KEYS,
  );
};

const checkDistinct: Validator = ({ value, params, fieldName }) => {
  if (isEmpty(value)) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    return 'array';
  }
  const property = typeof params[0] === 'string' ? params[0] : undefined;
  const seenValues = new Set<unknown>();
  const errors: FieldError[] = [];
  for (const [index, item] of value.entries()) {
    const comparedValue = comparedValueOf(item, property);
    if (isComparable(comparedValue)) {
      if (seenValues.has(comparedValue)) {
        errors.push({
          field: duplicateFieldOf(fieldName, index, property),
          key: 'duplicate',
        });
      }
      seenValues.add(comparedValue);
    }
  }
  return errors;
};

export const builtInValidators: Record<BuiltInRuleName, Validator> = {
  required: checkRequired,
  absent: checkAbsent,
  text: checkText,
  length: checkLength,
  email: checkEmail,
  matches: checkMatches,
  integer: checkInteger,
  id: checkId,
  number: checkNumber,
  isNumeric: checkNumeric,
  boolean: checkBoolean,
  oneOf: checkOneOf,
  arrayLength: checkArrayLength,
  distinct: checkDistinct,
};
