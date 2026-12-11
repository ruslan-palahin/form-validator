import type { FieldError, RuleError, Validator } from './types.js';
import { idErrorOf, isEmpty, isId } from './value-checks.js';

const itemErrorOf = (field: string, error: RuleError): FieldError => {
  if (error.params === undefined) {
    return { field, key: error.key };
  }
  return { field, key: error.key, params: error.params };
};

export const uniqueValidator =
  (
    findOwnerId: (value: string) => Promise<string | number | null | undefined>,
  ): Validator =>
  async ({ value, context }) => {
    if (isEmpty(value)) {
      return undefined;
    }
    if (typeof value !== 'string') {
      return 'text';
    }
    const ownerId = await findOwnerId(value);
    const isFree = ownerId === null || ownerId === undefined;
    const isOwnRecord = ownerId === context.ownId;
    if (isFree || isOwnRecord) {
      return undefined;
    }
    return 'taken';
  };

export const existingIdValidator =
  (
    find: (id: number) => Promise<object | boolean | null | undefined>,
  ): Validator =>
  async ({ value }) => {
    if (isEmpty(value)) {
      return undefined;
    }
    if (!isId(value)) {
      return idErrorOf(value);
    }
    const record = await find(value);
    const isMissing =
      record === null || record === undefined || record === false;
    if (isMissing) {
      return 'notFound';
    }
    return undefined;
  };

export const existingIdsValidator =
  (find: (ids: number[]) => Promise<number[]>): Validator =>
  async ({ value, fieldName }) => {
    if (isEmpty(value)) {
      return undefined;
    }
    if (!Array.isArray(value)) {
      return 'array';
    }
    const idErrors: FieldError[] = [];
    for (const [index, item] of value.entries()) {
      const idError = idErrorOf(item);
      if (idError !== undefined) {
        idErrors.push(itemErrorOf(`${fieldName}[${index}]`, idError));
      }
    }
    if (idErrors.length > 0) {
      return idErrors;
    }
    const ids = value.filter(isId);
    if (ids.length === 0) {
      return undefined;
    }
    const foundIds = new Set(await find([...new Set(ids)]));
    const notFoundErrors: FieldError[] = [];
    for (const [index, item] of value.entries()) {
      const isMissingId = isId(item) && !foundIds.has(item);
      if (isMissingId) {
        notFoundErrors.push({ field: `${fieldName}[${index}]`, key: 'notFound' });
      }
    }
    return notFoundErrors;
  };
