import type { RuleError } from './types.js';

export type BoundKeys = { min: string; max: string };

const INTEGER_COLUMN_MAX = 2_147_483_647;

export const NUMBER_BOUND_KEYS: BoundKeys = { min: 'min', max: 'max' };

export const isEmpty = (value: unknown): boolean => {
  if (value === undefined || value === null) {
    return true;
  }
  return typeof value === 'string' && value.trim() === '';
};

export const isNonArrayObject = (
  value: unknown,
): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value);

export const ownValueOf = (source: unknown, name: string): unknown => {
  if (typeof source !== 'object' || source === null) {
    return undefined;
  }
  if (!Object.hasOwn(source, name)) {
    return undefined;
  }
  return Reflect.get(source, name);
};

export const numberParamOf = (param: unknown): number | undefined => {
  if (typeof param === 'number') {
    return param;
  }
  const isNonBlankText = typeof param === 'string' && param.trim() !== '';
  if (isNonBlankText) {
    return Number(param);
  }
  return undefined;
};

export const boundErrorOf = (
  size: number,
  min: number | undefined,
  max: number | undefined,
  keys: BoundKeys,
): RuleError | undefined => {
  if (min !== undefined && size < min) {
    return { key: keys.min, params: { n: min } };
  }
  if (max !== undefined && size > max) {
    return { key: keys.max, params: { n: max } };
  }
  return undefined;
};

export const idErrorOf = (value: unknown): RuleError | undefined => {
  if (!isInteger(value)) {
    return { key: 'integer' };
  }
  return boundErrorOf(value, 1, INTEGER_COLUMN_MAX, NUMBER_BOUND_KEYS);
};

export const isId = (value: unknown): value is number =>
  idErrorOf(value) === undefined;
