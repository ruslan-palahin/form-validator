import type { JsonObject } from './types.js';

export const isAbsent = (value: unknown): value is null | undefined =>
  value === undefined || value === null;

export const isJsonObject = (input: unknown): input is JsonObject =>
  typeof input === 'object' && input !== null && !Array.isArray(input);
