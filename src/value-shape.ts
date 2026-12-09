import type { JsonObject } from './types.js';

export const isAbsent = (value: unknown): value is null | undefined =>
  value === undefined || value === null;

export const isJsonObject = (input: unknown): input is JsonObject => {
  if (typeof input !== 'object' || input === null) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(input);
  return prototype === Object.prototype || prototype === null;
};

export const ownValueOf = (input: JsonObject, name: string): unknown =>
  Object.hasOwn(input, name) ? input[name] : undefined;
